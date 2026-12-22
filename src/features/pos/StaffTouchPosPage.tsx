import * as React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import type { Order, OrderItem, PaymentMethod, Product, TransactionKind } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { calculateOrderTotals } from '@/lib/domain';
import { formatCurrency, getTodayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ReceiptPreviewDialog } from './ReceiptPreviewDialog';

function getTileAccent(prod: Product): string {
  if (prod.category === 'medical_gas') {
    return 'border-[#06B2BC]/50 bg-[#06B2BC]/10 hover:bg-[#06B2BC]/15 text-foreground';
  }
  if (prod.category === 'industrial_gas') {
    return 'border-primary/40 bg-primary/10 hover:bg-primary/15 text-foreground';
  }
  if (prod.category === 'cylinder_unit') {
    return 'border-[#0684C6]/45 bg-[#0684C6]/10 hover:bg-[#0684C6]/15 text-foreground';
  }
  return 'border-border bg-card hover:bg-accent/50 text-foreground';
}

export function StaffTouchPosPage() {
  const {
    products,
    customers,
    orders,
    payments,
    settings,
    dailyLocks,
    isOnline,
    offlineQueue,
    createOrder,
    syncOfflineQueue,
  } = usePosStore();

  const activeProducts = products.filter((p) => p.status === 'active');
  const [customerId, setCustomerId] = React.useState('c_walkin');
  const [channel, setChannel] = React.useState<'counter' | 'phone' | 'delivery'>('counter');
  const [cart, setCart] = React.useState<OrderItem[]>([]);
  const [discount, setDiscount] = React.useState(0);
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('cash');
  const [cashTendered, setCashTendered] = React.useState('');
  const [referenceNo, setReferenceNo] = React.useState('');
  const [proofNote, setProofNote] = React.useState('');
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(
    null
  );
  const [previewOrder, setPreviewOrder] = React.useState<Order | null>(null);

  const selectedCustomer = customers.find((c) => c.id === customerId) ?? customers[0];
  const today = getTodayISO();
  const isTodayLocked = Boolean(dailyLocks[today]);

  const getUnitPrice = (prod: Product, kind: TransactionKind): number => {
    if (kind === 'new_tank_deposit') return prod.depositPrice;
    if (kind === 'rental') return prod.rentalPrice;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  const handleTileTap = (prod: Product) => {
    setFeedback(null);
    const defaultKind: TransactionKind = prod.trackCylinderSpace ? 'swap_refill' : 'accessory_sale';
    const unitPrice = getUnitPrice(prod, defaultKind);

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id && i.kind === defaultKind);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].quantity + 1;
        next[idx] = { ...next[idx], quantity: qty, lineTotal: Number((qty * unitPrice).toFixed(2)) };
        return next;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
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

  const adjustCartQty = (idx: number, delta: number) => {
    setCart((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
      return prev.map((item, i) =>
        i === idx
          ? { ...item, quantity: nextQty, lineTotal: Number((nextQty * item.unitPrice).toFixed(2)) }
          : item
      );
    });
  };

  const changeItemKind = (idx: number, kind: TransactionKind) => {
    setCart((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const prod = products.find((p) => p.id === item.productId);
        const unitPrice = prod ? getUnitPrice(prod, kind) : item.unitPrice;
        return { ...item, kind, unitPrice, lineTotal: Number((item.quantity * unitPrice).toFixed(2)) };
      })
    );
  };

  const totals = calculateOrderTotals(cart, discount, settings.vatRate, settings.vatEnabled);
  const numericCash = Number(cashTendered) || 0;
  const changeDue = paymentMethod === 'cash' ? Math.max(0, numericCash - totals.grandTotal) : 0;

  const handleCheckout = () => {
    setFeedback(null);
    const res = createOrder({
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
      setFeedback({ type: 'error', text: res.error ?? 'Could not complete checkout.' });
      return;
    }

    setCart([]);
    setDiscount(0);
    setCashTendered('');
    setReferenceNo('');
    setProofNote('');

    if (res.queuedOffline) {
      setFeedback({
        type: 'warning',
        text: 'Saved to Offline Queue. Reconnect and tap Sync to transmit to Owner Dashboard without duplicates.',
      });
      return;
    }

    setFeedback({
      type: 'success',
      text: `Receipt #${res.data!.receiptNumber} confirmed. Inventory updated and Owner notified.`,
    });
    setPreviewOrder(res.data!);
  };

  const handleSync = () => {
    const res = syncOfflineQueue();
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error ?? 'Sync failed' });
    } else {
      setFeedback({
        type: 'success',
        text: `Synced ${res.data!.syncedCount} offline order(s) to server (${res.data!.skippedDuplicates} duplicate(s) prevented).`,
      });
    }
  };

  const todayOrders = orders.filter((o) => o.date === today).slice(0, 8);

  return (
    <div className="space-y-5">
      {(!isOnline || offlineQueue.length > 0) && (
        <Alert variant="warning">
          <WifiOff className="h-4 w-4 mt-0.5 shrink-0" />
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <span>
              {!isOnline
                ? 'Offline Mode active: confirmed orders will queue locally with unique submission IDs.'
                : `${offlineQueue.length} offline order(s) waiting to synchronize with Owner Dashboard.`}
            </span>
            {isOnline && offlineQueue.length > 0 && (
              <Button size="sm" onClick={handleSync}>
                <RefreshCw className="h-3.5 w-3.5" />
                Sync Now
              </Button>
            )}
          </div>
        </Alert>
      )}

      {isTodayLocked && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>Today ({today}) is locked by the Owner. New sales cannot be posted.</div>
        </Alert>
      )}

      {feedback && (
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
          <div>{feedback.text}</div>
        </Alert>
      )}

      {/* Main Split: Left Touch Product Tiles | Right Persistent Order Cart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Color-Coded Fast-Food-Style Product Tiles */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold tracking-tight">Tap Product to Add</h1>
              <p className="text-xs text-muted-foreground">
                Prices are locked to Owner settings. Stock updates automatically on checkout.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-56"
                aria-label="Select customer"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'counter' | 'phone' | 'delivery')}
                className="w-28"
                aria-label="Order channel"
              >
                <option value="counter">Walk-In</option>
                <option value="phone">Phone</option>
                <option value="delivery">Delivery</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {activeProducts.map((prod) => {
              const price = getUnitPrice(prod, prod.trackCylinderSpace ? 'swap_refill' : 'accessory_sale');
              const inCartQty = cart
                .filter((c) => c.productId === prod.id)
                .reduce((s, c) => s + c.quantity, 0);

              return (
                <button
                  key={prod.id}
                  type="button"
                  disabled={isTodayLocked}
                  onClick={() => handleTileTap(prod)}
                  className={`relative rounded-xl border-2 p-4 text-left transition-all active:scale-[0.98] flex flex-col justify-between min-h-[132px] ${getTileAccent(
                    prod
                  )}`}
                >
                  {inCartQty > 0 && (
                    <span className="absolute right-2.5 top-2.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
                      {inCartQty}
                    </span>
                  )}
                  <div>
                    <div className="font-bold text-[15px] leading-snug pr-6">{prod.name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{prod.unitLabel}</div>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-2">
                    <div className="text-lg font-extrabold text-primary dark:text-foreground">
                      {formatCurrency(price, settings.currencySymbol)}
                    </div>
                    {prod.trackCylinderSpace && (
                      <Badge variant={prod.currentFullQty <= 5 ? 'warning' : 'secondary'}>
                        Full {prod.currentFullQty}/{prod.maxFullCapacity}
                      </Badge>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Persistent Touch Order Summary & Checkout */}
        <Card className="lg:col-span-5 flex flex-col">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle>Order Summary</CardTitle>
              <Badge variant="outline">{totals.totalItemsSold} unit(s)</Badge>
            </div>
            <CardDescription>Customer: {selectedCustomer?.name}</CardDescription>
          </CardHeader>

          <CardContent className="flex-1 flex flex-col justify-between space-y-4">
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
                  Tap any gas or cylinder tile on the left to start an order.
                </div>
              ) : (
                cart.map((item, idx) => {
                  const prod = products.find((p) => p.id === item.productId);
                  return (
                    <div
                      key={`${item.productId}-${item.kind}-${idx}`}
                      className="rounded-xl border border-border bg-muted/40 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{item.productName}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatCurrency(item.unitPrice, settings.currencySymbol)} each
                          </div>
                        </div>
                        <div className="font-bold text-sm">
                          {formatCurrency(item.lineTotal, settings.currencySymbol)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        {prod?.trackCylinderSpace ? (
                          <Select
                            value={item.kind}
                            onChange={(e) => changeItemKind(idx, e.target.value as TransactionKind)}
                            className="h-8 text-xs w-36"
                          >
                            <option value="swap_refill">Refill / Swap</option>
                            <option value="new_tank_deposit">New Cylinder</option>
                            <option value="rental">Rental</option>
                          </Select>
                        ) : (
                          <span className="text-xs text-muted-foreground">Accessory</span>
                        )}

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => adjustCartQty(idx, -1)}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </Button>
                          <span className="w-8 text-center font-bold text-sm">{item.quantity}</span>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => adjustCartQty(idx, 1)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => adjustCartQty(idx, -item.quantity)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Totals & Checkout Controls */}
            <div className="space-y-3 border-t border-border pt-3">
              <div className="rounded-xl bg-muted/40 border border-border p-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{formatCurrency(totals.subtotal, settings.currencySymbol)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Discount</span>
                  <Input
                    type="number"
                    min={0}
                    value={discount || ''}
                    placeholder="0.00"
                    onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                    className="h-7 w-24 text-right text-xs"
                  />
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">VAT (12% taxable)</span>
                  <span>{formatCurrency(totals.vatAmount, settings.currencySymbol)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-lg font-bold">
                  <span>Total</span>
                  <span className="text-primary">
                    {formatCurrency(totals.grandTotal, settings.currencySymbol)}
                  </span>
                </div>
              </div>

              <Select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                aria-label="Payment method"
              >
                <option value="cash">Cash</option>
                <option value="cod">Cash on Delivery (Ref Required)</option>
                <option value="bank_transfer">Bank Transfer (Ref Required)</option>
                <option value="e_wallet">E-Wallet / GCash (Ref Required)</option>
                {selectedCustomer?.creditTerms !== 'walk_in' && (
                  <option value="credit">
                    Approved B2B Credit ({selectedCustomer.creditTerms.replace('_', ' ').toUpperCase()})
                  </option>
                )}
              </Select>

              {paymentMethod === 'cash' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    type="number"
                    min={0}
                    placeholder={`Cash received (${totals.grandTotal.toFixed(0)})`}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                  />
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 flex items-center justify-between text-xs">
                    <span className="text-emerald-700 dark:text-emerald-300">Change</span>
                    <span className="font-bold text-emerald-900 dark:text-emerald-200">
                      {formatCurrency(changeDue, settings.currencySymbol)}
                    </span>
                  </div>
                </div>
              )}

              {(paymentMethod === 'cod' ||
                paymentMethod === 'bank_transfer' ||
                paymentMethod === 'e_wallet') && (
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    placeholder="Reference No. (required)"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                  />
                  <Input
                    placeholder="Proof note"
                    value={proofNote}
                    onChange={(e) => setProofNote(e.target.value)}
                  />
                </div>
              )}

              <Button
                size="lg"
                className="w-full h-12 text-base font-bold"
                disabled={cart.length === 0 || isTodayLocked}
                onClick={handleCheckout}
              >
                <Receipt className="h-5 w-5" />
                {isOnline ? 'Confirm Sale & Print Receipt' : 'Queue Sale Offline'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Today's Shift Transaction History */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Today&apos;s Shift Transactions</CardTitle>
          <CardDescription>Finalized sales cannot be edited or deleted by Staff Manager.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Receipt</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {todayOrders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono font-semibold">#{o.receiptNumber}</TableCell>
                  <TableCell className="font-medium">{o.customerName}</TableCell>
                  <TableCell className="text-xs">{o.totalItemsSold} unit(s)</TableCell>
                  <TableCell>
                    <Badge variant={o.paymentStatus === 'paid' ? 'success' : 'warning'}>
                      {o.paymentMethod.replace('_', ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    {formatCurrency(o.grandTotal, settings.currencySymbol)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => setPreviewOrder(o)}>
                      Print / View
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {todayOrders.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-6">
                    No confirmed sales yet today.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ReceiptPreviewDialog
        order={previewOrder}
        payment={payments.find((p) => p.orderId === previewOrder?.id)}
        settings={settings}
        onClose={() => setPreviewOrder(null)}
      />
    </div>
  );
}
