import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import type { Order, OrderItem, PaymentMethod, Product, TransactionKind } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import {
  calculateOrderTotals,
  canRolePerform,
  computeFinancialSummary,
  getSpaceDiagnostics,
} from '@/lib/domain';
import { formatCurrency, getTodayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ReceiptPreviewDialog } from './ReceiptPreviewDialog';

export function PosPage() {
  const {
    products,
    customers,
    orders,
    payments,
    expenses,
    settings,
    currentUser,
    dailyLocks,
    createOrder,
    voidOrRefundOrder,
  } = usePosStore();

  // 2-Step New Sale Modal state
  const [showSaleModal, setShowSaleModal] = React.useState(false);
  const [modalStep, setModalStep] = React.useState<1 | 2>(1);

  const [customerId, setCustomerId] = React.useState('c_walkin');
  const [channel, setChannel] = React.useState<'counter' | 'delivery'>('counter');
  const [cart, setCart] = React.useState<OrderItem[]>([]);
  const [qtyDrafts, setQtyDrafts] = React.useState<Record<string, number>>({});
  const [kindDrafts, setKindDrafts] = React.useState<Record<string, TransactionKind>>({});
  const [discount, setDiscount] = React.useState(0);
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('cash');
  const [cashTendered, setCashTendered] = React.useState('');
  const [referenceNo, setReferenceNo] = React.useState('');
  const [proofNote, setProofNote] = React.useState('');

  const [receiptSearch, setReceiptSearch] = React.useState('');
  const [feedback, setFeedback] = React.useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [previewOrder, setPreviewOrder] = React.useState<Order | null>(null);

  const selectedCustomer = customers.find((c) => c.id === customerId) ?? customers[0];
  const today = getTodayISO();
  const isTodayLocked = Boolean(dailyLocks[today]);
  const canVoid = currentUser ? canRolePerform(currentUser.role, 'pos:void_refund') : false;

  const todaySummary = React.useMemo(
    () => computeFinancialSummary(orders, payments, expenses, today, today),
    [orders, payments, expenses, today]
  );

  const getUnitPrice = (prod: Product, kind: TransactionKind): number => {
    if (kind === 'new_tank_deposit') return prod.depositPrice;
    if (kind === 'rental') return prod.rentalPrice;
    if (selectedCustomer?.customPrices?.[prod.id] !== undefined) {
      return selectedCustomer.customPrices[prod.id];
    }
    return prod.sellPrice;
  };

  // Update cart prices when customer switches (custom hospital/company pricing)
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  const openNewSaleModal = () => {
    setModalError(null);
    setModalStep(1);
    setShowSaleModal(true);
  };

  const resetSaleDraft = () => {
    setCart([]);
    setQtyDrafts({});
    setKindDrafts({});
    setDiscount(0);
    setPaymentMethod('cash');
    setCashTendered('');
    setReferenceNo('');
    setProofNote('');
    setCustomerId('c_walkin');
    setChannel('counter');
    setModalError(null);
    setModalStep(1);
  };

  const isProductSelected = (productId: string) => cart.some((i) => i.productId === productId);

  const toggleProductSelection = (prod: Product) => {
    setModalError(null);
    const defaultKind: TransactionKind = prod.trackCylinderSpace ? 'swap_refill' : 'accessory_sale';
    const kind = kindDrafts[prod.id] ?? defaultKind;
    const qty = Math.max(1, Number(qtyDrafts[prod.id] ?? 1));
    const unitPrice = getUnitPrice(prod, kind);

    setCart((prev) => {
      const exists = prev.some((i) => i.productId === prod.id);
      if (exists) {
        return prev.filter((i) => i.productId !== prod.id);
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          kind,
          quantity: qty,
          unitPrice,
          unitCost: prod.costPrice,
          vatExempt: prod.vatExempt,
          lineTotal: Number((qty * unitPrice).toFixed(2)),
        },
      ];
    });
  };

  const updateProductDraftQty = (prod: Product, qty: number) => {
    const safeQty = Math.max(1, qty || 1);
    setQtyDrafts((d) => ({ ...d, [prod.id]: safeQty }));
    setCart((prev) =>
      prev.map((item) =>
        item.productId === prod.id
          ? { ...item, quantity: safeQty, lineTotal: Number((safeQty * item.unitPrice).toFixed(2)) }
          : item
      )
    );
  };

  const updateProductDraftKind = (prod: Product, kind: TransactionKind) => {
    setKindDrafts((d) => ({ ...d, [prod.id]: kind }));
    const unitPrice = getUnitPrice(prod, kind);
    setCart((prev) =>
      prev.map((item) =>
        item.productId === prod.id
          ? { ...item, kind, unitPrice, lineTotal: Number((item.quantity * unitPrice).toFixed(2)) }
          : item
      )
    );
  };

  const updateCartQty = (idx: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((_, i) => i !== idx));
      return;
    }
    setCart((prev) =>
      prev.map((item, i) =>
        i === idx
          ? { ...item, quantity: qty, lineTotal: Number((qty * item.unitPrice).toFixed(2)) }
          : item
      )
    );
  };

  const totals = calculateOrderTotals(cart, discount, settings.vatRate, settings.vatEnabled);
  const numericCash = Number(cashTendered) || 0;
  const changeDue = paymentMethod === 'cash' ? Math.max(0, numericCash - totals.grandTotal) : 0;

  const handleCheckout = async () => {
    setModalError(null);
    const res = await createOrder({
      customerId,
      channel,
      items: cart,
      discount,
      paymentMethod,
      cashTendered: paymentMethod === 'cash' ? numericCash : undefined,
      referenceNo,
      proofNote,
    });
    if (!res.ok) {
      setModalError(res.error ?? 'Could not complete order.');
      return;
    }
    resetSaleDraft();
    setShowSaleModal(false);
    setFeedback({
      type: 'success',
      text: `Receipt #${res.data!.receiptNumber} posted and cylinder spaces updated.`,
    });
    setPreviewOrder(res.data!);
  };

  const handleVoidRefund = (order: Order, mode: 'voided' | 'refunded') => {
    const reason = window.prompt(
      `Enter Owner approval reason to ${mode === 'voided' ? 'VOID' : 'REFUND'} Receipt #${order.receiptNumber}:`
    );
    if (!reason) return;
    const res = voidOrRefundOrder(order.id, mode, reason);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error ?? 'Action failed' });
    } else {
      setFeedback({
        type: 'success',
        text: `Receipt #${order.receiptNumber} marked as ${mode.toUpperCase()} and stock restored.`,
      });
    }
  };

  const filteredOrders = React.useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return orders
      .filter((o) => {
        if (!q) return true;
        return (
          String(o.receiptNumber).includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.paymentMethod.toLowerCase().includes(q)
        );
      })
      .slice(0, 15);
  }, [orders, receiptSearch]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Manual POS</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Enter walk-in or B2B cylinder quantities, calculate totals automatically, and issue sequential itemized receipts.
          </p>
        </div>
        <Button onClick={openNewSaleModal} disabled={isTodayLocked}>
          <Plus className="h-4 w-4" />
          New Sale
        </Button>
      </div>

      {isTodayLocked && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            Today ({today}) has been <strong>LOCKED</strong> by the Owner. New sales cannot be posted;
            fixes require an Owner-approved Void or Refund.
          </div>
        </Alert>
      )}

      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'destructive' : 'success'}>
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          )}
          <div>{feedback.text}</div>
        </Alert>
      )}

      {/* Today's Counter Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Today&apos;s Billed Sales</CardDescription>
            <CardTitle className="text-xl">
              {formatCurrency(todaySummary.grossSales, settings.currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {todaySummary.orderCount} receipt(s) today
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Units Sold Today</CardDescription>
            <CardTitle className="text-xl">{todaySummary.totalItemsSold} unit(s)</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Walk-in &amp; delivery combined
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Cash / Verified Today</CardDescription>
            <CardTitle className="text-xl text-emerald-600 dark:text-emerald-400">
              {formatCurrency(todaySummary.cashCollected, settings.currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Pending proofs: {formatCurrency(todaySummary.pendingVerification, settings.currencySymbol)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unpaid B2B Credit Today</CardDescription>
            <CardTitle className="text-xl text-amber-600 dark:text-amber-400">
              {formatCurrency(todaySummary.unpaidCredit, settings.currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Net 15 / Net 30 accounts
          </CardContent>
        </Card>
      </div>

      {/* Recent Sequential Receipts */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Recent Sequential Receipts</CardTitle>
              <CardDescription>
                Click any receipt to preview/print. Voids and refunds require Owner PIN authorization.
              </CardDescription>
            </div>
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                placeholder="Filter receipt # or customer..."
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt #</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Items Sold</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="text-right">Grand Total</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredOrders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono font-semibold">#{o.receiptNumber}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{o.date}</TableCell>
                  <TableCell className="font-medium">{o.customerName}</TableCell>
                  <TableCell>{o.totalItemsSold} unit(s)</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        o.paymentStatus === 'paid'
                          ? 'success'
                          : o.paymentStatus === 'pending_verification'
                          ? 'warning'
                          : 'info'
                      }
                    >
                      {o.paymentMethod.replace('_', ' ')} · {o.paymentStatus.replace('_', ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    {formatCurrency(o.grandTotal, settings.currencySymbol)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={o.status === 'completed' ? 'outline' : 'destructive'}>
                      {o.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-1">
                    <Button variant="outline" size="sm" onClick={() => setPreviewOrder(o)}>
                      Receipt
                    </Button>
                    {canVoid && o.status === 'completed' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleVoidRefund(o, 'refunded')}
                        title="Owner Refund"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {filteredOrders.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-xs text-muted-foreground py-8">
                    No receipts match your search.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* 2-Step New Sale Modal */}
      <Dialog
        open={showSaleModal}
        onOpenChange={(open) => {
          setShowSaleModal(open);
          if (!open) setModalError(null);
        }}
        title={modalStep === 1 ? 'Step 1 of 2: Select Products' : 'Step 2 of 2: Current Order Cart'}
        description={
          modalStep === 1
            ? 'Select one or more gas cylinders or accessories, set quantities, then click Next.'
            : `Review quantities, discounts, VAT, and payment for ${selectedCustomer?.name}.`
        }
        className="max-w-4xl"
      >
        <div className="space-y-4">
          {/* Step Progress Pills */}
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setModalStep(1)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors ${
                modalStep === 1
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-foreground hover:bg-accent'
              }`}
            >
              <span>1. Select Products</span>
              {cart.length > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 text-[10px]">{cart.length}</span>
              )}
            </button>
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => setModalStep(2)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors disabled:opacity-40 ${
                modalStep === 2
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              <ShoppingCart className="h-3 w-3" />
              <span>2. Current Order Cart</span>
            </button>
          </div>

          {modalError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <div>{modalError}</div>
            </Alert>
          )}

          {modalStep === 1 ? (
            <>
              {/* Customer & Channel Row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground block mb-1">
                    Customer
                  </label>
                  <Select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    aria-label="Select customer"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{' '}
                        {c.creditTerms !== 'walk_in'
                          ? `(${c.creditTerms.replace('_', ' ').toUpperCase()})`
                          : ''}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">
                    Channel
                  </label>
                  <Select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as 'counter' | 'delivery')}
                    aria-label="Order channel"
                  >
                    <option value="counter">Walk-In</option>
                    <option value="delivery">Delivery</option>
                  </Select>
                </div>
              </div>

              {/* Multi-Select Product Grid */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 max-h-[48vh] overflow-y-auto pr-1">
                {products.map((prod) => {
                  const diag = getSpaceDiagnostics(prod);
                  const selected = isProductSelected(prod.id);
                  const cartItem = cart.find((i) => i.productId === prod.id);
                  const defaultKind: TransactionKind = prod.trackCylinderSpace
                    ? 'swap_refill'
                    : 'accessory_sale';
                  const kind = cartItem?.kind ?? kindDrafts[prod.id] ?? defaultKind;
                  const qty = cartItem?.quantity ?? qtyDrafts[prod.id] ?? 1;
                  const price = getUnitPrice(prod, kind);
                  const hasCustomPrice =
                    kind === 'swap_refill' && selectedCustomer?.customPrices?.[prod.id] !== undefined;

                  return (
                    <div
                      key={prod.id}
                      onClick={() => toggleProductSelection(prod)}
                      className={`cursor-pointer rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                        selected
                          ? 'border-primary bg-accent/40 ring-1 ring-primary'
                          : 'border-border bg-card hover:border-foreground/30'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                selected
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-input bg-card'
                              }`}
                            >
                              {selected && <Check className="h-3.5 w-3.5" />}
                            </div>
                            <div>
                              <div className="font-semibold text-sm leading-snug">{prod.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {prod.unitLabel} · {prod.vatExempt ? 'VAT-Exempt' : 'VATable'}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-sm text-primary">
                              {formatCurrency(price, settings.currencySymbol)}
                            </div>
                            {hasCustomPrice && (
                              <Badge variant="info" className="text-[10px]">
                                B2B Rate
                              </Badge>
                            )}
                          </div>
                        </div>

                        {prod.trackCylinderSpace && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 pl-7">
                            <Badge variant={diag.isLowFullStock ? 'warning' : 'success'}>
                              Full: {prod.currentFullQty} / {prod.maxFullCapacity}
                            </Badge>
                            <Badge variant={diag.isEmptyOverflow ? 'destructive' : 'secondary'}>
                              Empty: {prod.currentEmptyQty} / {prod.maxEmptyCapacity}
                            </Badge>
                            {diag.hasMissingTankAlert && (
                              <Badge variant="destructive">Missing: {diag.missingTanks}</Badge>
                            )}
                          </div>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-2 pt-2 border-t border-border/70"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {prod.trackCylinderSpace ? (
                          <Select
                            value={kind}
                            onChange={(e) =>
                              updateProductDraftKind(prod, e.target.value as TransactionKind)
                            }
                            className="h-8 text-xs flex-1"
                          >
                            <option value="swap_refill">Swap / Refill</option>
                            <option value="new_tank_deposit">New Tank Deposit</option>
                            <option value="rental">Tank Rental</option>
                          </Select>
                        ) : (
                          <span className="text-xs text-muted-foreground flex-1">Accessory Sale</span>
                        )}

                        <Input
                          type="number"
                          min={1}
                          value={qty}
                          onChange={(e) => updateProductDraftQty(prod, Number(e.target.value))}
                          className="h-8 w-16 text-center font-semibold"
                          aria-label={`Quantity for ${prod.name}`}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant={selected ? 'secondary' : 'outline'}
                          onClick={() => toggleProductSelection(prod)}
                        >
                          {selected ? 'Selected' : 'Select'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Step 1 Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                <div className="text-xs text-muted-foreground">
                  <strong>{cart.length}</strong> product(s) selected ·{' '}
                  <strong>{totals.totalItemsSold}</strong> unit(s) · Est.{' '}
                  <strong className="text-foreground">
                    {formatCurrency(totals.grandTotal, settings.currencySymbol)}
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowSaleModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => setModalStep(2)}
                  >
                    Next: Order Cart
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Step 2: Current Order Cart & Checkout */}
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {cart.map((item, idx) => (
                  <div
                    key={`${item.productId}-${item.kind}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{item.productName}</div>
                      <div className="text-xs text-muted-foreground">
                        {item.kind.replace(/_/g, ' ')} ·{' '}
                        {formatCurrency(item.unitPrice, settings.currencySymbol)}
                      </div>
                    </div>
                    <Input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => updateCartQty(idx, Number(e.target.value) || 0)}
                      className="h-8 w-16 text-center font-semibold bg-card"
                    />
                    <div className="w-24 text-right font-semibold">
                      {formatCurrency(item.lineTotal, settings.currencySymbol)}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => updateCartQty(idx, 0)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {cart.length === 0 && (
                  <div className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                    Your cart is empty. Click Back to select products.
                  </div>
                )}
              </div>

              {/* Totals Breakdown */}
              <div className="rounded-xl bg-muted/40 p-3.5 space-y-2 text-sm border border-border">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{formatCurrency(totals.subtotal, settings.currencySymbol)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Discount ({settings.currencySymbol})</span>
                  <Input
                    type="number"
                    min={0}
                    value={discount || ''}
                    placeholder="0.00"
                    onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                    className="h-7 w-28 text-right bg-card"
                  />
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    VAT ({Math.round(settings.vatRate * 100)}% on taxable items)
                  </span>
                  <span>{formatCurrency(totals.vatAmount, settings.currencySymbol)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
                  <span>Grand Total</span>
                  <span className="text-primary">
                    {formatCurrency(totals.grandTotal, settings.currencySymbol)}
                  </span>
                </div>
              </div>

              {/* Payment Controls */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">
                    Payment Method
                  </label>
                  <Select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="cash">Cash (Immediate Verified)</option>
                    <option value="cod">Cash on Delivery / COD (Ref Required)</option>
                    <option value="bank_transfer">Bank Transfer (Pending Verification)</option>
                    <option value="e_wallet">E-Wallet / GCash (Pending Verification)</option>
                    {selectedCustomer?.creditTerms !== 'walk_in' && (
                      <option value="credit">
                        B2B Credit ({selectedCustomer.creditTerms.replace('_', ' ').toUpperCase()})
                      </option>
                    )}
                  </Select>
                </div>

                {paymentMethod === 'cash' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground block mb-1">
                        Cash Tendered
                      </label>
                      <Input
                        type="number"
                        min={0}
                        placeholder={totals.grandTotal.toFixed(2)}
                        value={cashTendered}
                        onChange={(e) => setCashTendered(e.target.value)}
                      />
                    </div>
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 flex flex-col justify-center">
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        Change Due
                      </span>
                      <span className="font-bold text-emerald-900 dark:text-emerald-200">
                        {formatCurrency(changeDue, settings.currencySymbol)}
                      </span>
                    </div>
                  </div>
                )}

                {(paymentMethod === 'cod' ||
                  paymentMethod === 'bank_transfer' ||
                  paymentMethod === 'e_wallet') && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="Receipt / Reference Number (required)"
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                    />
                    <Input
                      placeholder="Payment proof note (e.g., transfer slip received)"
                      value={proofNote}
                      onChange={(e) => setProofNote(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {/* Step 2 Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <Button type="button" variant="outline" onClick={() => setModalStep(1)}>
                  <ArrowLeft className="h-4 w-4" />
                  Back to Products
                </Button>
                <Button
                  type="button"
                  disabled={cart.length === 0 || isTodayLocked}
                  onClick={handleCheckout}
                >
                  <Receipt className="h-4 w-4" />
                  Post Sale &amp; Issue Receipt
                </Button>
              </div>
            </>
          )}
        </div>
      </Dialog>

      <ReceiptPreviewDialog
        order={previewOrder}
        payment={payments.find((p) => p.orderId === previewOrder?.id)}
        settings={settings}
        onClose={() => setPreviewOrder(null)}
      />
    </div>
  );
}
