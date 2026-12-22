import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronsUpDown,
  CircleDot,
  CreditCard,
  Cylinder,
  FileText,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';
import type {
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  ProductCategory,
  SplitPaymentEntry,
  TransactionKind,
} from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { calculateDiscountAmount, calculateOrderTotals, STAFF_MAX_DISCOUNT_PCT } from '@/lib/domain';
import { addDaysISO, formatCurrency, getTodayISO } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';
import { ReceiptPreviewDialog } from './ReceiptPreviewDialog';

function parseFormattedNumber(raw: string): number {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?$/.test(raw.trim())) return 0;
  const cleaned = raw.replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatFixedWithCommas(val: number): string {
  return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getTileAccent(prod: Product, selected: boolean): string {
  if (selected) {
    return 'border-primary bg-primary/[0.06] ring-1 ring-primary/30';
  }
  if (prod.category === 'medical_oxygen') {
    return 'border-border bg-card hover:border-[#06B2BC]/60 hover:bg-[#06B2BC]/[0.04]';
  }
  if (prod.category === 'industrial_oxygen') {
    return 'border-border bg-card hover:border-primary/50 hover:bg-primary/[0.03]';
  }
  return 'border-border bg-card hover:border-[#0684C6]/60 hover:bg-[#0684C6]/[0.04]';
}

export function StaffTouchPosPage() {
  const {
    products,
    customers,
    orders,
    payments,
    cylinderUnits,
    moneyAccounts,
    settings,
    currentUser,
    dailyLocks,
    isOnline,
    offlineQueue,
    createOrder,
    syncOfflineQueue,
  } = usePosStore();

  const activeProducts = products.filter((p) => p.status === 'active');

  // Top-level POS tabs: New Sale | Today's Receipts (in header right side)
  const [activePosTab, setActivePosTab] = React.useState<'new_sale' | 'receipts'>('new_sale');
  // Guided 2-step checkout inside New Sale
  const [step, setStep] = React.useState<1 | 2>(1);
  const page = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    page.current?.closest('main')?.scrollTo(0, 0);
  }, [activePosTab, step]);


  // Step 1 filters
  const [categoryTab, setCategoryTab] = React.useState<'all' | ProductCategory>('all');
  const [productQuery, setProductQuery] = React.useState('');

  // Cart & Step 2 checkout state
  const [cart, setCart] = React.useState<OrderItem[]>([]);
  const [resumingDraft, setResumingDraft] = React.useState<Order | null>(null);
  const [customerId, setCustomerId] = React.useState('c_walkin');
  const [walkInName, setWalkInName] = React.useState('');
  const [channel, setChannel] = React.useState<'counter' | 'phone' | 'delivery'>('counter');
  const [discountMode, setDiscountMode] = React.useState<'fixed' | 'percent'>('fixed');
  const [discountValue, setDiscountValue] = React.useState(0);
  const [discountReason, setDiscountReason] = React.useState('');
  const [discountPreset, setDiscountPreset] = React.useState<'none' | 'bulk' | 'special_customer'>('none');

  const [paymentMode, setPaymentMode] = React.useState<'full' | 'partial' | 'split'>('full');
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('cash');
  const [partialAmountInput, setPartialAmountInput] = React.useState('');
  const [splitLegs, setSplitLegs] = React.useState<SplitPaymentEntry[]>([
    { method: 'cash', amount: 0 },
    { method: 'gcash', amount: 0 },
  ]);
  const [accountId, setAccountId] = React.useState(moneyAccounts[0]?.id ?? 'acc_cash');
  const [cashTendered, setCashTendered] = React.useState('');
  const [referenceNo, setReferenceNo] = React.useState('');
  const [proofNote, setProofNote] = React.useState('');

  // Charge Sales / PO fields (shown when paymentMethod === 'credit')
  const [poNumber, setPoNumber] = React.useState('');
  const [poFileName, setPoFileName] = React.useState('');
  const [authorizedRep, setAuthorizedRep] = React.useState('');
  const [billingAddress, setBillingAddress] = React.useState('');
  const [dueDate, setDueDate] = React.useState(() => addDaysISO(getTodayISO(), 30));

  // Today's Receipts table filters
  const [receiptSearch, setReceiptSearch] = React.useState('');
  const [receiptStatusFilter, setReceiptStatusFilter] = React.useState('all');
  const [receiptMethodFilter, setReceiptMethodFilter] = React.useState('all');
  const [receiptSort, setReceiptSort] = React.useState<{
    key: 'receipt' | 'total';
    dir: 'asc' | 'desc';
  }>({ key: 'receipt', dir: 'desc' });

  const [feedback, setFeedback] = React.useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [previewOrder, setPreviewOrder] = React.useState<Order | null>(null);

  const selectedCustomer = customers.find((c) => c.id === customerId) ?? customers[0];
  const today = getTodayISO();
  const isTodayLocked = Boolean(dailyLocks[today]);

  const visibleProducts = React.useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (categoryTab !== 'all' && p.category !== categoryTab) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.cylinderSize.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, categoryTab, productQuery]);

  const getUnitPrice = (prod: Product, kind: TransactionKind): number => {
    if (kind === 'cylinder_purchase') return prod.purchasePrice;
    if (kind === 'cylinder_rental_deposit') return prod.rentalDepositPrice;
    if (selectedCustomer?.customPrices?.[prod.id] !== undefined) {
      return selectedCustomer.customPrices[prod.id];
    }
    return prod.sellPrice;
  };

  React.useEffect(() => {
    setCart((prev) =>
      prev.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return item;
        const unitPrice = getUnitPrice(prod, item.kind);
        return { ...item, unitPrice, lineTotal: Number((unitPrice * item.quantity).toFixed(2)) };
      })
    );
    if (selectedCustomer?.creditTerms === 'walk_in' && paymentMethod === 'credit') {
      setPaymentMethod('cash');
    }
    if (selectedCustomer && resumingDraft?.customerId !== customerId) {
      setAuthorizedRep(selectedCustomer.contactPerson || '');
      setBillingAddress(selectedCustomer.address || '');
      const days = selectedCustomer.creditTerms === 'net_15' ? 15 : 30;
      setDueDate(addDaysISO(today, days));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  const handleAddProduct = (prod: Product) => {
    setFeedback(null);
    const defaultKind: TransactionKind = 'cylinder_exchange';
    const unitPrice = getUnitPrice(prod, defaultKind);

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id && i.kind === defaultKind);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].quantity + 1;
        next[idx] = {
          ...next[idx],
          quantity: qty,
          lineTotal: Number((qty * unitPrice).toFixed(2)),
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          cylinderSize: prod.cylinderSize,
          kind: defaultKind,
          quantity: 1,
          unitPrice,
          unitCost: prod.costPrice,
          vatExempt: prod.vatExempt,
          lineTotal: unitPrice,
        },
      ];
    });
  };

  const adjustProductQtyFromGrid = (prod: Product, delta: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx < 0) return prev;
      const target = prev[idx];
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
      const next = [...prev];
      next[idx] = {
        ...target,
        quantity: nextQty,
        lineTotal: Number((nextQty * target.unitPrice).toFixed(2)),
      };
      return next;
    });
  };

  const adjustCartQty = (idx: number, delta: number) => {
    setCart((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
      const next = [...prev];
      next[idx] = {
        ...target,
        quantity: nextQty,
        lineTotal: Number((nextQty * target.unitPrice).toFixed(2)),
      };
      return next;
    });
  };

  const changeCartItemKind = (idx: number, kind: TransactionKind) => {
    setCart((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const prod = products.find((p) => p.id === target.productId);
      const unitPrice = prod ? getUnitPrice(prod, kind) : target.unitPrice;
      const next = [...prev];
      next[idx] = {
        ...target,
        kind,
        unitPrice,
        lineTotal: Number((unitPrice * target.quantity).toFixed(2)),
      };
      return next;
    });
  };

  const rawSubtotal = cart.reduce((s, i) => s + i.lineTotal, 0);
  const discCalc = calculateDiscountAmount(rawSubtotal, discountMode, discountValue);
  const totals = calculateOrderTotals(cart, discCalc.amount, settings.vatRate, settings.vatEnabled);
  const totalSelectedUnits = cart.reduce((s, i) => s + i.quantity, 0);

  // Selected customer context: live outstanding credit & borrowed cylinders
  const customerOutstanding = React.useMemo(() => {
    if (!selectedCustomer || selectedCustomer.type === 'walk_in') return 0;
    return orders
      .filter((o) => o.customerId === selectedCustomer.id && o.status === 'completed')
      .reduce((s, o) => s + Math.max(0, o.grandTotal - (o.amountPaid ?? 0)), 0);
  }, [orders, selectedCustomer]);

  const customerBorrowedCyls = React.useMemo(() => {
    if (!selectedCustomer || selectedCustomer.type === 'walk_in') return 0;
    const fromRegistry = cylinderUnits.filter(
      (c) => c.customerId === selectedCustomer.id && c.status === 'borrowed'
    ).length;
    return Math.max(fromRegistry, selectedCustomer.borrowedCylinders ?? 0);
  }, [cylinderUnits, selectedCustomer]);

  const isStaffUser = currentUser?.role !== 'owner';
  const discountNeedsApproval = isStaffUser && discCalc.exceedsStaffLimit;
  const isCredit = paymentMode === 'full' && paymentMethod === 'credit';
  const creditExceedsLimit =
    isCredit &&
    selectedCustomer &&
    selectedCustomer.creditLimit > 0 &&
    customerOutstanding + totals.grandTotal > selectedCustomer.creditLimit;

  const splitPaidTotal = splitLegs.reduce((s, l) => s + Math.max(0, l.amount), 0);
  const partialPaidNum = parseFormattedNumber(partialAmountInput);
  const amountDueNow =
    paymentMode === 'partial'
      ? Math.min(totals.grandTotal, partialPaidNum)
      : paymentMode === 'split'
      ? splitPaidTotal
      : totals.grandTotal;
  const remainingBalance = Math.max(0, Number((totals.grandTotal - amountDueNow).toFixed(2)));
  const tenderedNum = parseFormattedNumber(cashTendered);
  const changeDue =
    paymentMode !== 'split' && paymentMethod === 'cash'
      ? Math.max(0, tenderedNum - amountDueNow)
      : 0;

  const handleCheckout = (asDraft = false) => {
    if (cart.length === 0) {
      setFeedback({ type: 'error', text: 'Select at least one gas product first.' });
      return;
    }
    if (!asDraft && discCalc.amount > 0 && !discountReason.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a Discount Reason when applying a discount.' });
      return;
    }
    if (!asDraft && isCredit) {
      if (!selectedCustomer || selectedCustomer.type === 'walk_in') {
        setFeedback({ type: 'error', text: 'Charge / Credit sales require a registered customer account.' });
        return;
      }
      if (!poNumber.trim() || !authorizedRep.trim()) {
        setFeedback({
          type: 'error',
          text: 'Charge / Credit sales require a Purchase Order (PO) Number and Authorized Representative.',
        });
        return;
      }
    }
    if (!asDraft && paymentMode === 'split') {
      const validLegs = splitLegs.filter((l) => l.amount > 0);
      if (validLegs.length < 2) {
        setFeedback({ type: 'error', text: 'Split payment requires at least 2 payment methods with amounts > 0.' });
        return;
      }
    }
    if (!asDraft && paymentMode === 'full' && paymentMethod === 'cash' && tenderedNum < totals.grandTotal) {
      setFeedback({
        type: 'error',
        text: `Cash tendered is short. Need at least ${formatCurrency(totals.grandTotal, settings.currencySymbol)}.`,
      });
      return;
    }

    const needsOwnerApproval = !asDraft && (discountNeedsApproval || Boolean(creditExceedsLimit));
    const approvalReasons: string[] = [];
    if (discountNeedsApproval) {
      approvalReasons.push(`Staff discount ${discCalc.effectivePct}% exceeds ${STAFF_MAX_DISCOUNT_PCT}% limit`);
    }
    if (creditExceedsLimit) {
      approvalReasons.push(`Exceeds credit limit of ${formatCurrency(selectedCustomer?.creditLimit ?? 0, settings.currencySymbol)}`);
    }

    const res = createOrder({
      resumingDraftId: resumingDraft?.id,
      customerId,
      customerNameOverride:
        customerId === 'c_walkin' && walkInName.trim()
          ? `Walk-In · ${walkInName.trim()}`
          : undefined,
      channel,
      items: cart,
      discount: discCalc.amount,
      discountInfo:
        discCalc.amount > 0
          ? {
              mode: discountMode,
              value: discountValue,
              amount: discCalc.amount,
              reason: discountReason.trim() || undefined,
              preset: discountPreset,
              exceededStaffLimit: discCalc.exceedsStaffLimit,
            }
          : undefined,
      paymentMethod: paymentMode === 'split' ? splitLegs[0]?.method ?? 'cash' : paymentMethod,
      splitPayments:
        paymentMode === 'split' ? splitLegs : undefined,
      partialAmountPaid: paymentMode === 'partial' ? partialPaidNum : undefined,
      purchaseOrder:
        isCredit
          ? {
              poNumber: poNumber.trim(),
              poFileName: poFileName || undefined,
              authorizedRep: authorizedRep.trim(),
              billingAddress: billingAddress.trim(),
              dueDate,
            }
          : undefined,
      dueDate: isCredit || paymentMode === 'partial' ? dueDate : undefined,
      pendingApproval: needsOwnerApproval,
      approvalReason: approvalReasons.join(' · ') || undefined,
      accountId,
      asDraft,
      cashTendered: paymentMode !== 'split' && paymentMethod === 'cash' ? tenderedNum : undefined,
      referenceNo: paymentMode === 'split' ? undefined : referenceNo.trim() || undefined,
      proofNote: proofNote.trim() || undefined,
    });
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error ?? 'Failed to record sale.' });
      return;
    }

    // Reset checkout back to Step 1 cleanly
    setCart([]);
    setResumingDraft(null);
    setDiscountMode('fixed');
    setDiscountValue(0);
    setDiscountReason('');
    setDiscountPreset('none');
    setPaymentMode('full');
    setPartialAmountInput('');
    setSplitLegs([
      { method: 'cash', amount: 0 },
      { method: 'gcash', amount: 0 },
    ]);
    setCashTendered('');
    setReferenceNo('');
    setProofNote('');
    setPoNumber('');
    setPoFileName('');
    setAuthorizedRep(selectedCustomer?.contactPerson ?? '');
    setBillingAddress(selectedCustomer?.address ?? '');
    setDueDate(addDaysISO(today, selectedCustomer?.creditTerms === 'net_15' ? 15 : 30));
    setWalkInName('');
    setStep(1);

    if (res.queuedOffline) {
      setFeedback({
        type: 'warning',
        text: asDraft ? 'Draft queued. Select Sync Now when online.' : 'Order queued. Select Sync Now when online.',
      });
      return;
    }
    if (res.data) {
      setFeedback({
        type: needsOwnerApproval ? 'warning' : 'success',
        text: asDraft
          ? `Draft #${res.data.receiptNumber} saved in Today's Receipts.`
          : needsOwnerApproval
          ? `Order #${res.data.receiptNumber} submitted for Owner Approval (${approvalReasons.join('; ')}).`
          : `Sale confirmed — Receipt #${res.data.receiptNumber} generated and saved to Today's Receipts.`,
      });
      if (!asDraft && !needsOwnerApproval) {
        setPreviewOrder(res.data);
      }
    }
  };

  const handleResumeDraft = (draft: Order) => {
    setFeedback(null);
    setResumingDraft(draft);
    setCart(draft.items.map((i) => ({ ...i })));
    setCustomerId(draft.customerId);
    if (draft.customerId === 'c_walkin' && draft.customerName.startsWith('Walk-In · ')) {
      setWalkInName(draft.customerName.replace('Walk-In · ', ''));
    } else {
      setWalkInName('');
    }
    setChannel(draft.channel);
    setDiscountMode(draft.discountInfo?.mode ?? 'fixed');
    setDiscountValue(draft.discountInfo?.value ?? draft.discount);
    setDiscountReason(draft.discountInfo?.reason ?? '');
    setPaymentMethod(draft.paymentMethod);
    const customer = customers.find((c) => c.id === draft.customerId);
    setAuthorizedRep(draft.purchaseOrder?.authorizedRep ?? customer?.contactPerson ?? '');
    setBillingAddress(draft.purchaseOrder?.billingAddress ?? customer?.address ?? '');
    setDueDate(draft.dueDate ?? addDaysISO(today, customer?.creditTerms === 'net_15' ? 15 : 30));
    setDiscountPreset(draft.discountInfo?.preset ?? 'none');
    setPaymentMode(draft.splitPayments?.length ? 'split' : draft.draftPartialAmount !== undefined ? 'partial' : 'full');
    setPartialAmountInput(draft.draftPartialAmount ? formatFixedWithCommas(draft.draftPartialAmount) : '');
    if (draft.splitPayments?.length) setSplitLegs(draft.splitPayments);
    setPoNumber(draft.purchaseOrder?.poNumber ?? '');
    setPoFileName(draft.purchaseOrder?.poFileName ?? '');
    setCashTendered('');
    setReferenceNo('');
    setProofNote('');
    setActivePosTab('new_sale');
    setStep(2);
  };

  // Today's Receipts data + filtering + pagination
  const todayOrders = React.useMemo(
    () => orders.filter((o) => o.date === today),
    [orders, today]
  );

  const receiptFilterAttrs: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'status',
        label: 'Status',
        icon: CircleDot,
        options: [
          { value: 'completed', label: 'Completed', dotColor: 'bg-emerald-500' },
          { value: 'draft', label: 'Draft', dotColor: 'bg-amber-500' },
          { value: 'voided', label: 'Voided', dotColor: 'bg-rose-500' },
        ],
      },
      {
        id: 'method',
        label: 'Payment Method',
        icon: CreditCard,
        options: [
          { value: 'cash', label: 'Cash' },
          { value: 'bank_transfer', label: 'Bank Transfer' },
          { value: 'e_wallet', label: 'E-Wallet' },
          { value: 'cod', label: 'COD' },
          { value: 'credit', label: 'B2B Credit' },
        ],
      },
    ],
    []
  );

  const filteredTodayOrders = React.useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    const list = todayOrders.filter((o) => {
      if (receiptStatusFilter !== 'all' && o.status !== receiptStatusFilter) return false;
      if (receiptMethodFilter !== 'all' && o.paymentMethod !== receiptMethodFilter) return false;
      if (!q) return true;
      return (
        String(o.receiptNumber).includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const cmp =
        receiptSort.key === 'receipt'
          ? a.receiptNumber - b.receiptNumber
          : a.grandTotal - b.grandTotal;
      return receiptSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [todayOrders, receiptSearch, receiptStatusFilter, receiptMethodFilter, receiptSort]);

  const receiptsPagination = usePagination(filteredTodayOrders, 10);

  const previewPayment = previewOrder
    ? payments.find((p) => p.orderId === previewOrder.id)
    : undefined;

  return (
    <div ref={page} className="space-y-5">
      {/* POS Header with Today's Receipts Tab on the Right Side */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">POS Mode</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {activePosTab === 'new_sale'
              ? step === 1
                ? 'Step 1 of 2 — Select gas cylinders and quantities, then click Next.'
                : 'Step 2 of 2 — Review order summary, select customer & payment, and confirm sale.'
              : `All receipts and drafts issued today (${today}).`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-1 text-xs">
            <button
              type="button"
              onClick={() => setActivePosTab('new_sale')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                activePosTab === 'new_sale'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              New Sale
              {totalSelectedUnits > 0 && activePosTab !== 'new_sale' && (
                <span className="ml-0.5 rounded-full bg-primary/15 px-1.5 text-[10px] font-bold text-primary tabular-nums">
                  {totalSelectedUnits}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActivePosTab('receipts')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                activePosTab === 'receipts'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              Today&apos;s Receipts
              <span
                className={`ml-0.5 rounded-full px-1.5 text-[10px] font-semibold tabular-nums ${
                  activePosTab === 'receipts'
                    ? 'bg-white/20 text-primary-foreground'
                    : 'bg-muted text-foreground'
                }`}
              >
                {todayOrders.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {isTodayLocked && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            Today ({today}) has been locked by the Owner. New sales cannot be posted until tomorrow.
          </div>
        </Alert>
      )}

      {!isOnline && (
        <Alert variant="warning">
          <WifiOff className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            <strong>Offline Mode Active:</strong> Confirmed sales will be queued safely on this
            device ({offlineQueue.length} queued).
          </div>
        </Alert>
      )}

      {offlineQueue.length > 0 && isOnline && (
        <Alert variant="info">
          <RefreshCw className="h-4 w-4 mt-0.5 shrink-0" />
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <span>{offlineQueue.length} offline order(s) ready to sync.</span>
            <Button
              size="sm"
              onClick={() => {
                const result = syncOfflineQueue();
                setFeedback({
                  type: result.ok ? 'success' : 'error',
                  text: result.error ?? `Synced ${result.data?.syncedCount ?? 0} queued order(s).`,
                });
              }}
            >
              Sync Now
            </Button>
          </div>
        </Alert>
      )}

      {feedback && !(feedback.type === 'error' && step === 2 && activePosTab === 'new_sale') && (
        <Alert
          variant={
            feedback.type === 'error'
              ? 'destructive'
              : feedback.type === 'warning'
              ? 'warning'
              : 'success'
          }
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <span>{feedback.text}</span>
            {feedback.type === 'success' && activePosTab === 'new_sale' && (
              <button
                type="button"
                onClick={() => setActivePosTab('receipts')}
                className="text-xs font-semibold underline hover:opacity-80"
              >
                View Today&apos;s Receipts →
              </button>
            )}
          </div>
        </Alert>
      )}

      {/* ================================================================= */}
      {/* TAB 1: NEW SALE (2-Step Guided Checkout)                          */}
      {/* ================================================================= */}
      {activePosTab === 'new_sale' && (
        <div className="space-y-5">
          {/* STEP 1: SELECT GAS PRODUCTS */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Category Pills + Quick Search */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'All Gases'],
                      ['medical_oxygen', 'Medical Oxygen'],
                      ['industrial_oxygen', 'Industrial Oxygen'],
                      ['other_gas', 'Other Gases'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCategoryTab(key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                        categoryTab === key
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-card text-muted-foreground border-border hover:text-foreground'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative w-64 max-w-full">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder="Search gas or cylinder size..."
                    className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                </div>
              </div>

              {/* Gas Product Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleProducts.map((prod) => {
                  const selectedQty = cart
                    .filter((i) => i.productId === prod.id)
                    .reduce((s, i) => s + i.quantity, 0);
                  const isSelected = selectedQty > 0;

                  return (
                    <div
                      key={prod.id}
                      onClick={() => !isTodayLocked && handleAddProduct(prod)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && !isTodayLocked) {
                          e.preventDefault();
                          handleAddProduct(prod);
                        }
                      }}
                      className={`rounded-xl border p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${getTileAccent(
                        prod,
                        isSelected
                      )} ${isTodayLocked ? 'opacity-50 pointer-events-none' : ''}`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                              <Cylinder className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-sm leading-tight truncate">
                                {prod.name}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {prod.cylinderSize} · {prod.sku}
                              </div>
                            </div>
                          </div>
                          {prod.vatExempt && (
                            <Badge variant="info" className="text-[10px] shrink-0">
                              VAT-Ex
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 tabular-nums">
                          <span>
                            Full: <strong className="text-foreground">{prod.currentFullQty}</strong>{' '}
                            / {prod.maxFullCapacity}
                          </span>
                          <span>
                            Empty: <strong className="text-foreground">{prod.currentEmptyQty}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-border/60">
                        <div className="text-base font-bold text-primary tabular-nums">
                          {formatCurrency(getUnitPrice(prod, 'cylinder_exchange'), settings.currencySymbol)}
                        </div>

                        {isSelected ? (
                          <div
                            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-background px-1.5 py-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => adjustProductQtyFromGrid(prod, -1)}
                              aria-label={`Decrease ${prod.name}`}
                              className="flex h-6 w-6 items-center justify-center rounded hover:bg-muted"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[20px] text-center text-xs font-bold tabular-nums">
                              {selectedQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustProductQtyFromGrid(prod, 1)}
                              aria-label={`Increase ${prod.name}`}
                              className="flex h-6 w-6 items-center justify-center rounded hover:bg-muted"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                            <Plus className="h-3.5 w-3.5" />
                            Add
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Action Bar -> Next: Order Summary (Clean, borderless, transparent) */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs">
                  <div>
                    <span className="text-muted-foreground">Selected: </span>
                    <strong className="text-foreground tabular-nums">
                      {totalSelectedUnits} cylinder{totalSelectedUnits === 1 ? '' : 's'}
                    </strong>{' '}
                    <span className="text-muted-foreground">({cart.length} line item{cart.length === 1 ? '' : 's'})</span>
                  </div>
                  <div className="h-4 w-px bg-border" />
                  <div>
                    <span className="text-muted-foreground">Est. Subtotal: </span>
                    <strong className="text-sm font-bold text-primary tabular-nums">
                      {formatCurrency(totals.subtotal, settings.currencySymbol)}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {cart.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCart([])}
                    >
                      Clear
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    disabled={cart.length === 0 || isTodayLocked}
                    onClick={() => {
                      setFeedback(null);
                      setStep(2);
                    }}
                  >
                    Next: Order Summary
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: ORDER SUMMARY, CUSTOMER & PAYMENT */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Products
                </Button>
                {resumingDraft && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-900 dark:text-amber-200">
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Resuming <strong>Draft #{resumingDraft.receiptNumber}</strong> — review and
                      confirm sale to issue final receipt.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setResumingDraft(null);
                        setCart([]);
                        setDiscountValue(0);
                        setDiscountReason('');
                        setCashTendered('');
                        setStep(1);
                      }}
                      className="ml-1 font-semibold underline hover:opacity-80"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Left: Order Summary */}
                <Card className="lg:col-span-7">
                  <CardContent className="p-3 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-semibold">Order Summary</h2>
                        <p className="text-xs text-muted-foreground">
                          Adjust quantities or switch transaction type (Exchange, Refill, Purchase,
                          Rental/Deposit).
                        </p>
                      </div>
                      <Badge variant="info" className="shrink-0 tabular-nums">
                        {totalSelectedUnits} unit{totalSelectedUnits === 1 ? '' : 's'}
                      </Badge>
                    </div>

                    <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                      {cart.map((item, idx) => (
                        <div
                          key={`${item.productId}-${item.kind}-${idx}`}
                          className="p-3.5 bg-background/50 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="font-semibold text-sm flex items-center gap-2">
                                <span>{item.productName}</span>
                                <span className="text-xs font-normal text-muted-foreground">
                                  ({item.cylinderSize})
                                </span>
                                {item.vatExempt && (
                                  <Badge variant="info" className="text-[10px]">
                                    VAT-Ex
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground tabular-nums mt-0.5">
                                {formatCurrency(item.unitPrice, settings.currencySymbol)} per unit
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-1 py-0.5">
                                <button
                                  type="button"
                                  onClick={() => adjustCartQty(idx, -1)}
                                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-muted"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-[22px] text-center text-xs font-bold tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustCartQty(idx, 1)}
                                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-muted"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                              <div className="w-24 text-right font-bold text-sm tabular-nums">
                                {formatCurrency(item.lineTotal, settings.currencySymbol)}
                              </div>
                              <button
                                type="button"
                                onClick={() => setCart((p) => p.filter((_, i) => i !== idx))}
                                aria-label={`Remove ${item.productName}`}
                                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] text-muted-foreground">
                              Transaction Type:
                            </span>
                            <Select
                              value={item.kind}
                              onChange={(e) =>
                                changeCartItemKind(idx, e.target.value as TransactionKind)
                              }
                              className="h-8 w-full sm:w-56 text-xs"
                            >
                              <option value="cylinder_exchange">Cylinder Exchange</option>
                              <option value="cylinder_refill">Cylinder Refill</option>
                              <option value="cylinder_purchase">Cylinder Purchase</option>
                              <option value="cylinder_rental_deposit">
                                Cylinder Rental / Deposit
                              </option>
                            </Select>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Automatic Subtotal, Discount Governance, VAT & Grand Total */}
                    <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Subtotal</span>
                        <span className="font-medium tabular-nums">
                          {formatCurrency(totals.subtotal, settings.currencySymbol)}
                        </span>
                      </div>

                      {/* Discount Management (% or Fixed + Presets + Reason) */}
                      <div className="space-y-2 border-y border-border/70 py-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-foreground">Discount</span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setDiscountMode('fixed');
                                  setDiscountPreset('none');
                                }}
                                className={`px-2 py-0.5 rounded font-medium ${
                                  discountMode === 'fixed'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground'
                                }`}
                              >
                                {settings.currencySymbol}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDiscountMode('percent');
                                  setDiscountPreset('none');
                                }}
                                className={`px-2 py-0.5 rounded font-medium ${
                                  discountMode === 'percent'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground'
                                }`}
                              >
                                %
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setDiscountMode('percent');
                                setDiscountValue(5);
                                setDiscountPreset('bulk');
                                setDiscountReason('Bulk cylinder purchase (5%)');
                              }}
                              className="rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                            >
                              Bulk 5%
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDiscountMode('percent');
                                setDiscountValue(10);
                                setDiscountPreset('special_customer');
                                setDiscountReason('Special customer discount (10%)');
                              }}
                              className="rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                            >
                              Special 10%
                            </button>
                            <Input
                              type="number"
                              min={0}
                              max={discountMode === 'percent' ? 100 : totals.subtotal}
                              value={discountValue || ''}
                              onChange={(e) => {
                                setDiscountPreset('none');
                                setDiscountValue(Math.max(0, Number(e.target.value) || 0));
                              }}
                              placeholder="0"
                              className="w-24 h-7 text-right text-xs tabular-nums"
                            />
                          </div>
                        </div>

                        {discCalc.amount > 0 && (
                          <div className="space-y-1.5">
                            <Input
                              value={discountReason}
                              onChange={(e) => setDiscountReason(e.target.value)}
                              placeholder="Discount reason (required, e.g., Regular hospital bulk order)"
                              className="h-7 text-xs"
                            />
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                                Applied: -{formatCurrency(discCalc.amount, settings.currencySymbol)} ({discCalc.effectivePct}%)
                              </span>
                              {discountNeedsApproval && (
                                <span className="font-semibold text-amber-700 dark:text-amber-300">
                                  Over {STAFF_MAX_DISCOUNT_PCT}% — Owner Approval Required
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>VAT ({Math.round(settings.vatRate * 100)}% on taxable gases)</span>
                        <span className="tabular-nums">
                          {formatCurrency(totals.vatAmount, settings.currencySymbol)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-border pt-2.5 text-base font-bold">
                        <span>Grand Total</span>
                        <span className="text-primary tabular-nums">
                          {formatCurrency(totals.grandTotal, settings.currencySymbol)}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Right: Customer Context, Payment Methods, Split/Partial & Charge PO */}
                <Card className="lg:col-span-5">
                  <CardContent className="p-3 sm:p-5 space-y-4">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <UserIcon className="h-4 w-4 text-primary" />
                      Customer &amp; Payment
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-medium block mb-1">Select Customer</label>
                        <Select
                          value={customerId}
                          onChange={(e) => setCustomerId(e.target.value)}
                        >
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                              {c.creditTerms !== 'walk_in'
                                ? ` (${c.creditTerms.replace('_', ' ').toUpperCase()})`
                                : ''}
                            </option>
                          ))}
                        </Select>
                      </div>

                      {/* Customer Context Strip */}
                      {selectedCustomer && selectedCustomer.type !== 'walk_in' && (
                        <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-[11px] grid grid-cols-2 gap-x-3 gap-y-1">
                          <div>
                            <span className="text-muted-foreground">Type: </span>
                            <strong className="capitalize">{selectedCustomer.type}</strong>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Borrowed Cyl: </span>
                            <strong className="tabular-nums">{customerBorrowedCyls}</strong>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Outstanding: </span>
                            <strong className="text-amber-700 dark:text-amber-400 tabular-nums">
                              {formatCurrency(customerOutstanding, settings.currencySymbol)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Limit: </span>
                            <strong className="tabular-nums">
                              {formatCurrency(selectedCustomer.creditLimit, settings.currencySymbol)}
                            </strong>
                          </div>
                        </div>
                      )}

                      {customerId === 'c_walkin' && (
                        <div>
                          <label className="text-xs font-medium block mb-1">
                            Walk-In Customer Name (optional)
                          </label>
                          <Input
                            value={walkInName}
                            onChange={(e) => setWalkInName(e.target.value)}
                            placeholder="e.g., Juan Dela Cruz"
                          />
                        </div>
                      )}

                      {/* Payment Mode Toggle: Full | Partial | Split */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium block">Payment Mode</label>
                        <div className="grid grid-cols-3 rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                          {(
                            [
                              ['full', 'Full Payment'],
                              ['partial', 'Partial'],
                              ['split', 'Split Payment'],
                            ] as const
                          ).map(([k, lbl]) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => {
                                setPaymentMode(k);
                                if (k !== 'full' && paymentMethod === 'credit') setPaymentMethod('cash');
                                setFeedback(null);
                              }}
                              className={`rounded-md py-1.5 font-medium transition-colors ${
                                paymentMode === k
                                  ? 'bg-primary text-primary-foreground'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium block mb-1">Order Channel</label>
                          <Select
                            value={channel}
                            onChange={(e) =>
                              setChannel(e.target.value as 'counter' | 'phone' | 'delivery')
                            }
                          >
                            <option value="counter">Counter</option>
                            <option value="phone">Phone</option>
                            <option value="delivery">Delivery</option>
                          </Select>
                        </div>
                        {paymentMode !== 'split' && (
                          <div>
                            <label className="text-xs font-medium block mb-1">Payment Method</label>
                            <Select
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                            >
                              <option value="cash">Cash</option>
                              <option value="gcash">GCash</option>
                              <option value="maya">Maya</option>
                              <option value="bank_transfer">Bank Transfer</option>
                              <option value="card">Credit / Debit Card</option>
                              <option value="check">Check Payment</option>
                              <option value="cod">COD</option>
                              {paymentMode === 'full' && selectedCustomer && selectedCustomer.type !== 'walk_in' && (
                                <option value="credit">
                                  Charge / Credit (Utang)
                                </option>
                              )}
                            </Select>
                          </div>
                        )}
                      </div>

                      {/* SPLIT PAYMENT BUILDER */}
                      {paymentMode === 'split' && (
                        <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span>Split Payment Legs</span>
                            <button
                              type="button"
                              onClick={() =>
                                setSplitLegs((prev) => [...prev, { method: 'maya', amount: 0 }])
                              }
                              className="text-primary hover:underline"
                            >
                              + Add Method
                            </button>
                          </div>
                          {splitLegs.map((leg, i) => (
                            <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                              <Select
                                aria-label={`Payment method ${i + 1}`}
                                value={leg.method}
                                onChange={(e) =>
                                  setSplitLegs((prev) =>
                                    prev.map((l, idx) =>
                                      idx === i
                                        ? { ...l, method: e.target.value as SplitPaymentEntry['method'] }
                                        : l
                                    )
                                  )
                                }
                                className="col-span-5 h-8 text-xs"
                              >
                                <option value="cash">Cash</option>
                                <option value="gcash">GCash</option>
                                <option value="maya">Maya</option>
                                <option value="bank_transfer">Bank</option>
                                <option value="card">Card</option>
                                <option value="check">Check</option>
                              </Select>
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                aria-label={`Split amount ${i + 1}`}
                                value={leg.amount || ''}
                                onChange={(e) =>
                                  setSplitLegs((prev) =>
                                    prev.map((l, idx) =>
                                      idx === i ? { ...l, amount: Math.max(0, Number(e.target.value) || 0) } : l
                                    )
                                  )
                                }
                                placeholder="Amount"
                                className="col-span-5 h-8 text-xs tabular-nums"
                              />
                              <button
                                type="button"
                                disabled={splitLegs.length <= 2}
                                onClick={() => setSplitLegs((prev) => prev.filter((_, idx) => idx !== i))}
                                className="col-span-2 flex justify-center text-muted-foreground hover:text-destructive disabled:opacity-30"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                          <div className="flex justify-between text-xs pt-1 border-t border-border tabular-nums">
                            <span>
                              Paid: <strong>{formatCurrency(splitPaidTotal, settings.currencySymbol)}</strong>
                            </span>
                            <span className={remainingBalance > 0 ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                              Balance: {formatCurrency(remainingBalance, settings.currencySymbol)}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* PARTIAL PAYMENT INPUT */}
                      {paymentMode === 'partial' && (
                        <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
                          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] font-medium block mb-1">
                                Initial Paid ({settings.currencySymbol})
                              </label>
                              <Input
                                type="text"
                                inputMode="decimal"
                                aria-label="Initial paid"
                                value={partialAmountInput}
                                onChange={(e) =>
                                  setPartialAmountInput(e.target.value)
                                }
                                placeholder="0.00"
                                className="h-8 text-xs tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium block mb-1">
                                Balance Due Date
                              </label>
                              <Input
                                type="date"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
                                className="h-8 text-xs"
                              />
                            </div>
                          </div>
                          <div className="text-xs text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                            Remaining Credit Balance: {formatCurrency(remainingBalance, settings.currencySymbol)}
                          </div>
                        </div>
                      )}

                      {/* CHARGE SALES / PURCHASE ORDER (PO) PANEL */}
                      {paymentMode !== 'split' && paymentMethod === 'credit' && (
                        <div className="rounded-xl border border-primary/30 bg-primary/[0.03] p-3.5 space-y-2.5">
                          <div className="text-xs font-semibold text-primary">
                            Charge Sale &amp; Purchase Order (PO) Details
                          </div>
                          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] font-medium block mb-1">PO Number *</label>
                              <Input
                                value={poNumber}
                                onChange={(e) => setPoNumber(e.target.value)}
                                placeholder="PO-2026-0042"
                                className="h-8 text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium block mb-1">Due Date *</label>
                              <Input
                                type="date"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
                                className="h-8 text-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[11px] font-medium block mb-1">
                              Authorized Representative *
                            </label>
                            <Input
                              value={authorizedRep}
                              onChange={(e) => setAuthorizedRep(e.target.value)}
                              placeholder="Name of approving officer"
                              className="h-8 text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium block mb-1">
                              Billing Address
                            </label>
                            <Input
                              value={billingAddress}
                              onChange={(e) => setBillingAddress(e.target.value)}
                              className="h-8 text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium block mb-1">
                              Upload PO Copy / Photo (optional)
                            </label>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              onChange={(e) => setPoFileName(e.target.files?.[0]?.name ?? '')}
                              className="block w-full text-[11px] text-muted-foreground file:mr-2 file:rounded file:border file:border-border file:bg-card file:px-2 file:py-1 file:text-[11px]"
                            />
                          </div>
                          {creditExceedsLimit && (
                            <div className="rounded-lg bg-amber-100 dark:bg-amber-950/60 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                              Exceeds credit limit — will be submitted for Owner Approval.
                            </div>
                          )}
                        </div>
                      )}

                      {paymentMode !== 'split' && paymentMethod !== 'credit' && (
                        <div>
                          <label className="text-xs font-medium block mb-1">
                            Receive Into Account
                          </label>
                          <Select
                            value={accountId}
                            onChange={(e) => setAccountId(e.target.value)}
                          >
                            {moneyAccounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      )}

                      {paymentMode !== 'split' && paymentMethod === 'cash' && (
                        <div className="space-y-2.5 pt-1">
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-xs font-medium block mb-1">Cash Tendered</label>
                              <Input
                                type="text"
                                inputMode="decimal"
                                aria-label="Cash tendered"
                                value={cashTendered}
                                onChange={(e) =>
                                  setCashTendered(e.target.value)
                                }
                                placeholder={formatFixedWithCommas(amountDueNow)}
                                className="tabular-nums"
                              />
                            </div>
                            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 flex flex-col justify-center">
                              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                Change Due
                              </div>
                              <div className="text-base font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
                                {formatCurrency(changeDue, settings.currencySymbol)}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: 'Exact', val: amountDueNow },
                              { label: '₱1,000', val: 1000 },
                              { label: '₱2,000', val: 2000 },
                              { label: '₱5,000', val: 5000 },
                            ].map((q) => (
                              <Button
                                key={q.label}
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => setCashTendered(formatFixedWithCommas(q.val))}
                              >
                                {q.label}
                              </Button>
                            ))}
                          </div>
                        </div>
                      )}

                      {paymentMode !== 'split' &&
                        (paymentMethod === 'gcash' ||
                          paymentMethod === 'maya' ||
                          paymentMethod === 'bank_transfer' ||
                          paymentMethod === 'card' ||
                          paymentMethod === 'check' ||
                          paymentMethod === 'e_wallet' ||
                          paymentMethod === 'cod') && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="text-xs font-medium block mb-1">Reference #</label>
                            <Input
                              value={referenceNo}
                              onChange={(e) => setReferenceNo(e.target.value)}
                              placeholder="GCash / Bank ref"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium block mb-1">Proof Note</label>
                            <Input
                              value={proofNote}
                              onChange={(e) => setProofNote(e.target.value)}
                              placeholder="Optional note"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {feedback?.type === 'error' && <Alert variant="destructive">{feedback.text}</Alert>}
                    <div className="flex items-center justify-between text-sm font-medium">
                      <span>Amount due now</span>
                      <strong className="tabular-nums">
                        {formatCurrency(isCredit ? 0 : paymentMode === 'split' ? totals.grandTotal : amountDueNow, settings.currencySymbol)}
                      </strong>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-3 border-t border-border">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-10"
                        disabled={cart.length === 0 || isTodayLocked}
                        onClick={() => handleCheckout(true)}
                      >
                        <FileText className="h-4 w-4" />
                        Save Draft
                      </Button>
                      <Button
                        type="button"
                        className="min-h-10 h-auto flex-auto whitespace-normal"
                        disabled={cart.length === 0 || isTodayLocked}
                        onClick={() => handleCheckout(false)}
                      >
                        <Receipt className="h-4 w-4" />
                        Confirm Sale &amp; Generate Receipt
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: TODAY'S RECEIPTS (Matches Users-Table Design)              */}
      {/* ================================================================= */}
      {activePosTab === 'receipts' && (
        <div className="rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64 max-w-full">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={receiptSearch}
                  onChange={(e) => setReceiptSearch(e.target.value)}
                  placeholder="Search receipt #, customer, gas..."
                  className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                />
              </div>
              <TableFilterPopover
                attributes={receiptFilterAttrs}
                values={{ status: receiptStatusFilter, method: receiptMethodFilter }}
                onChange={(attrId, val) => {
                  if (attrId === 'status') setReceiptStatusFilter(val);
                  else if (attrId === 'method') setReceiptMethodFilter(val);
                }}
                onClearAll={() => {
                  setReceiptStatusFilter('all');
                  setReceiptMethodFilter('all');
                }}
              />
            </div>

            <Button
              size="sm"
              onClick={() => {
                setActivePosTab('new_sale');
                setStep(1);
              }}
            >
              <Plus className="h-4 w-4" />
              New Sale
            </Button>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">
                  <button
                    type="button"
                    onClick={() =>
                      setReceiptSort((prev) =>
                        prev.key === 'receipt'
                          ? { key: 'receipt', dir: prev.dir === 'asc' ? 'desc' : 'asc' }
                          : { key: 'receipt', dir: 'desc' }
                      )
                    }
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Receipt #
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Gas Items</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() =>
                      setReceiptSort((prev) =>
                        prev.key === 'total'
                          ? { key: 'total', dir: prev.dir === 'asc' ? 'desc' : 'asc' }
                          : { key: 'total', dir: 'desc' }
                      )
                    }
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors ml-auto"
                  >
                    Grand Total
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead className="text-right pr-4">Receipt</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {receiptsPagination.paginatedItems.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="text-center py-10 text-sm text-muted-foreground">
                    No receipts recorded today yet.
                  </TableCell>
                </TableRow>
              ) : (
                receiptsPagination.paginatedItems.map((o) => {
                  const statusDot =
                    o.status === 'completed'
                      ? 'bg-emerald-500'
                      : o.status === 'draft'
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="pl-4 font-mono text-xs font-semibold tabular-nums">
                        #{o.receiptNumber}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                        {new Date(o.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </TableCell>
                      <TableCell className="font-medium text-sm">{o.customerName}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {o.items
                          .map((i) => `${i.quantity}× ${i.productName} (${i.cylinderSize})`)
                          .join(', ')}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground capitalize">
                        {o.paymentMethod.replace('_', ' ')}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground capitalize whitespace-nowrap">
                          <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
                          {o.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-sm tabular-nums whitespace-nowrap">
                        {formatCurrency(o.grandTotal, settings.currencySymbol)}
                      </TableCell>
                      <TableCell className="text-right pr-4 whitespace-nowrap space-x-2">
                        {o.status === 'draft' ? (
                          <button
                            type="button"
                            onClick={() => handleResumeDraft(o)}
                            className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/15 transition-colors"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                            Resume Draft
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPreviewOrder(o)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            View / Print
                          </button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <TablePagination
            page={receiptsPagination.page}
            pageSize={receiptsPagination.pageSize}
            totalItems={receiptsPagination.totalItems}
            itemLabel="receipts"
            onPageChange={receiptsPagination.setPage}
            className="rounded-b-xl"
          />
        </div>
      )}

      <ReceiptPreviewDialog
        order={previewOrder}
        payment={previewPayment}
        settings={settings}
        onClose={() => setPreviewOrder(null)}
      />
    </div>
  );
}
