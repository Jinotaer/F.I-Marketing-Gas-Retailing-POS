import * as React from 'react';
import {
  Check,
  CheckCircle2,
  ChevronsUpDown,
  CircleDot,
  Clock,
  CreditCard,
  Plus,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { usePosStore } from '@/store/usePosStore';
import { formatCurrency, getTodayISO } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';

export function PurchasesPage() {
  const {
    purchases,
    products,
    moneyAccounts,
    settings,
    addPurchase,
    markPurchaseReceived,
    markPurchasePaid,
  } = usePosStore();

  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [paymentFilter, setPaymentFilter] = React.useState('all');
  const [sort, setSort] = React.useState<{ key: 'date' | 'total'; dir: 'asc' | 'desc' }>({
    key: 'date',
    dir: 'desc',
  });

  const [showModal, setShowModal] = React.useState(false);
  const [supplierName, setSupplierName] = React.useState('Luzon Cryogenic Gas Plant');
  const [productId, setProductId] = React.useState(products[0]?.id ?? 'p_med_o2');
  const [quantity, setQuantity] = React.useState(12);
  const [unitCost, setUnitCost] = React.useState(420);
  const [amountPaid, setAmountPaid] = React.useState(5040);
  const [paymentStatus, setPaymentStatus] = React.useState<'paid' | 'partially_paid' | 'unpaid'>('paid');
  const [accountId, setAccountId] = React.useState(moneyAccounts[1]?.id ?? moneyAccounts[0]?.id ?? 'acc_bank');
  const [status, setStatus] = React.useState<'received' | 'pending'>('received');
  const [referenceNo, setReferenceNo] = React.useState('');
  const [notes, setNotes] = React.useState('');

  const totalPurchases = purchases.reduce((s, p) => s + p.totalCost, 0);
  const totalPaid = purchases.reduce((s, p) => s + p.amountPaid, 0);
  const outstanding = Math.max(0, totalPurchases - totalPaid);
  const paidPct = totalPurchases > 0 ? Math.round((totalPaid / totalPurchases) * 100) : 0;
  const outPct = totalPurchases > 0 ? Math.round((outstanding / totalPurchases) * 100) : 0;

  const filterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'status',
        label: 'Delivery Status',
        icon: CircleDot,
        options: [
          { value: 'received', label: 'Received', dotColor: 'bg-emerald-500' },
          { value: 'pending', label: 'Pending', dotColor: 'bg-amber-500' },
        ],
      },
      {
        id: 'payment',
        label: 'Payment Status',
        icon: CreditCard,
        options: [
          { value: 'paid', label: 'Paid', dotColor: 'bg-emerald-500' },
          { value: 'partially_paid', label: 'Partially Paid', dotColor: 'bg-amber-500' },
          { value: 'unpaid', label: 'Unpaid', dotColor: 'bg-rose-500' },
        ],
      },
    ],
    []
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = purchases.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (paymentFilter !== 'all' && p.paymentStatus !== paymentFilter) return false;
      if (!q) return true;
      return (
        p.supplierName.toLowerCase().includes(q) ||
        p.productName.toLowerCase().includes(q) ||
        (p.referenceNo ?? '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const cmp = sort.key === 'date' ? a.date.localeCompare(b.date) : a.totalCost - b.totalCost;
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [purchases, query, statusFilter, paymentFilter, sort]);

  const pagination = usePagination(filtered, 10);

  const toggleSort = (key: 'date' | 'total') => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
    );
  };

  const computedTotal = quantity * unitCost;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === productId);
    const finalPaid =
      paymentStatus === 'paid' ? computedTotal : paymentStatus === 'unpaid' ? 0 : amountPaid;
    const res = addPurchase({
      date: getTodayISO(),
      supplierName: supplierName.trim(),
      productId,
      productName: prod?.name ?? productId,
      quantity,
      unitCost,
      amountPaid: finalPaid,
      paymentStatus,
      accountId,
      status,
      referenceNo: referenceNo.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    if (res.ok) {
      setReferenceNo('');
      setNotes('');
      setShowModal(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Purchases</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track gas refill plant restocks, supplier invoices, paid vs. outstanding payables, and cylinder intake.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowModal(true)}>
          <Plus className="h-4 w-4" />
          Add Purchase
        </Button>
      </div>

      {/* 4 GrowNegosyo KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Total Purchases</div>
            <div className="text-lg font-bold mt-0.5">
              {formatCurrency(totalPurchases, settings.currencySymbol)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              {purchases.filter((p) => p.status === 'received').length} received
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
            <CreditCard className="h-5 w-5" />
          </div>
          <div className="flex-1 space-y-1">
            <div className="text-xs text-muted-foreground">Amount Paid</div>
            <div className="text-lg font-bold">{formatCurrency(totalPaid, settings.currencySymbol)}</div>
            <div className="text-[11px] text-muted-foreground">{paidPct}% of total purchases</div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full bg-primary" style={{ width: `${paidPct}%` }} />
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
            <Clock className="h-5 w-5" />
          </div>
          <div className="flex-1 space-y-1">
            <div className="text-xs text-muted-foreground">Outstanding</div>
            <div className="text-lg font-bold">{formatCurrency(outstanding, settings.currencySymbol)}</div>
            <div className="text-[11px] text-muted-foreground">{outPct}% remaining payable</div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full bg-amber-500" style={{ width: `${outPct}%` }} />
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Purchase Orders</div>
            <div className="text-lg font-bold mt-0.5">{purchases.length}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              {purchases.filter((p) => p.status === 'pending').length} pending pickup
            </div>
          </div>
        </Card>
      </div>

      {/* Purchases Table (Users-Table Design) */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search purchases..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
            <TableFilterPopover
              attributes={filterAttributes}
              values={{ status: statusFilter, payment: paymentFilter }}
              onChange={(attrId, val) => {
                if (attrId === 'status') setStatusFilter(val);
                else if (attrId === 'payment') setPaymentFilter(val);
              }}
              onClearAll={() => {
                setStatusFilter('all');
                setPaymentFilter('all');
              }}
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Purchase #</TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort('date')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  Date
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Gas Product</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('total')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors ml-auto"
                >
                  Total Amount
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead className="text-right pr-4">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.paginatedItems.map((p) => {
              const payDot =
                p.paymentStatus === 'paid'
                  ? 'bg-emerald-500'
                  : p.paymentStatus === 'partially_paid'
                  ? 'bg-amber-500'
                  : 'bg-rose-500';
              return (
                <TableRow key={p.id}>
                  <TableCell className="pl-4 font-mono text-xs font-semibold tabular-nums">
                    {p.referenceNo || p.id}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                    {p.date}
                  </TableCell>
                  <TableCell className="font-medium text-sm">{p.supplierName}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {p.quantity}× {p.productName}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground capitalize whitespace-nowrap">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          p.status === 'received' ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {p.status}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground capitalize whitespace-nowrap">
                      <span className={`h-1.5 w-1.5 rounded-full ${payDot}`} />
                      {p.paymentStatus.replace('_', ' ')}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-semibold text-sm tabular-nums whitespace-nowrap">
                    {formatCurrency(p.totalCost, settings.currencySymbol)}
                  </TableCell>
                  <TableCell className="text-right pr-4 space-x-2 whitespace-nowrap">
                    {p.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => markPurchaseReceived(p.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:text-primary"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Receive
                      </button>
                    )}
                    {p.paymentStatus !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => markPurchasePaid(p.id)}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Pay Balance
                      </button>
                    )}
                    {p.status === 'received' && p.paymentStatus === 'paid' && (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {pagination.paginatedItems.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-10">
                  No purchases match your filter.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        <TablePagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          itemLabel="purchases"
          onPageChange={pagination.setPage}
          className="rounded-b-xl"
        />
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal} title="Add Supplier Purchase">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Supplier Name</label>
            <Input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Gas Product</label>
              <Select
                value={productId}
                onChange={(e) => {
                  setProductId(e.target.value);
                  const prod = products.find((p) => p.id === e.target.value);
                  if (prod) setUnitCost(prod.costPrice);
                }}
              >
                {products
                  .filter((p) => p.status === 'active')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.cylinderSize})
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Paid From Account</label>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {moneyAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Quantity</label>
              <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value) || 1)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Unit Cost ({settings.currencySymbol})</label>
              <Input type="number" min={0} value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Stock Status</label>
              <Select value={status} onChange={(e) => setStatus(e.target.value as 'received' | 'pending')}>
                <option value="received">Received Now</option>
                <option value="pending">Pending Pickup</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Payment Status</label>
              <Select
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(e.target.value as 'paid' | 'partially_paid' | 'unpaid')
                }
              >
                <option value="paid">Fully Paid</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="unpaid">Not Yet Paid</option>
              </Select>
            </div>
            {paymentStatus === 'partially_paid' ? (
              <div>
                <label className="text-xs font-medium block mb-1">Amount Paid Now</label>
                <Input
                  type="number"
                  min={0}
                  max={computedTotal}
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(Number(e.target.value) || 0)}
                />
              </div>
            ) : (
              <div>
                <label className="text-xs font-medium block mb-1">PO / Ref No.</label>
                <Input value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="PO-2026-..." />
              </div>
            )}
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Notes</label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Batch or delivery notes" />
          </div>
          <div className="rounded-lg border border-border bg-muted/40 p-2.5 flex justify-between text-sm font-semibold">
            <span>Total Cost</span>
            <span className="text-primary">{formatCurrency(computedTotal, settings.currencySymbol)}</span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">Save Purchase</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
