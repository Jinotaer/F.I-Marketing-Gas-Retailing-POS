import * as React from 'react';
import {
  Check,
  CheckCircle2,
  ChevronsUpDown,
  CircleDot,
  Clock,
  CreditCard,
  Cylinder,
  Download,
  Receipt,
  RotateCcw,
  Search,
  ShieldAlert,
  ShoppingCart,
  Store,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Order } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { exportToCsv, formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';
import { ReceiptPreviewDialog } from '@/features/pos/ReceiptPreviewDialog';

interface SalesPageProps {
  onOpenPosMode?: () => void;
}

export function SalesPage({ onOpenPosMode }: SalesPageProps) {
  const {
    orders,
    payments,
    products,
    settings,
    currentUser,
    voidOrRefundOrder,
    approvePendingOrder,
    rejectPendingOrder,
  } = usePosStore();

  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [paymentFilter, setPaymentFilter] = React.useState('all');
  const [channelFilter, setChannelFilter] = React.useState('all');
  const [sort, setSort] = React.useState<{ key: 'receipt' | 'total'; dir: 'asc' | 'desc' }>({
    key: 'receipt',
    dir: 'desc',
  });
  const [rejectionError, setRejectionError] = React.useState('');
  const [rejecting, setRejecting] = React.useState<Order | null>(null);
  const [previewOrder, setPreviewOrder] = React.useState<Order | null>(null);

  const filterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'status',
        label: 'Status',
        icon: CircleDot,
        options: [
          { value: 'completed', label: 'Completed', dotColor: 'bg-emerald-500' },
          { value: 'pending_approval', label: 'Pending Approval', dotColor: 'bg-amber-500' },
          { value: 'draft', label: 'Draft', dotColor: 'bg-slate-400' },
          { value: 'refunded', label: 'Refunded', dotColor: 'bg-rose-500' },
          { value: 'voided', label: 'Voided', dotColor: 'bg-rose-500' },
        ],
      },
      {
        id: 'payment',
        label: 'Payment',
        icon: CreditCard,
        options: [
          { value: 'paid', label: 'Paid', dotColor: 'bg-emerald-500' },
          { value: 'partially_paid', label: 'Partially Paid', dotColor: 'bg-amber-500' },
          { value: 'pending_verification', label: 'Pending Proof', dotColor: 'bg-amber-500' },
          { value: 'unpaid_credit', label: 'Unpaid Credit', dotColor: 'bg-rose-500' },
        ],
      },
      {
        id: 'channel',
        label: 'Channel',
        icon: Store,
        options: [
          { value: 'counter', label: 'Counter' },
          { value: 'delivery', label: 'Delivery' },
          { value: 'phone', label: 'Phone' },
        ],
      },
    ],
    []
  );

  const completed = orders.filter((o) => o.status === 'completed');
  const pendingApprovalOrders = orders.filter((o) => o.status === 'pending_approval');
  const totalSales = completed.reduce((s, o) => s + o.grandTotal, 0);
  const amountPaid = completed.reduce((s, o) => s + (o.amountPaid ?? 0), 0);
  const outstanding = Math.max(0, totalSales - amountPaid);
  const paidPct = totalSales > 0 ? Math.round((amountPaid / totalSales) * 100) : 0;
  const outPct = totalSales > 0 ? Math.round((outstanding / totalSales) * 100) : 0;

  // Live Cylinder Stock Chart data (Full vs Empty per active gas product — auto-updates when Products & Inventory changes!)
  const liveCylinderChartData = React.useMemo(() => {
    return products
      .filter((p) => p.status === 'active')
      .map((p) => ({
        name: `${p.name} (${p.cylinderSize})`,
        shortName: p.name.length > 16 ? `${p.name.slice(0, 15)}…` : p.name,
        full: p.currentFullQty,
        empty: p.currentEmptyQty,
      }));
  }, [products]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (paymentFilter !== 'all' && o.paymentStatus !== paymentFilter) return false;
      if (channelFilter !== 'all' && o.channel !== channelFilter) return false;
      if (!q) return true;
      return (
        String(o.receiptNumber).includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.paymentMethod.toLowerCase().includes(q) ||
        (o.purchaseOrder?.poNumber ?? '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const cmp =
        sort.key === 'receipt' ? a.receiptNumber - b.receiptNumber : a.grandTotal - b.grandTotal;
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [orders, query, statusFilter, paymentFilter, channelFilter, sort]);

  const pagination = usePagination(filtered, 10);

  const toggleSort = (key: 'receipt' | 'total') => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
    );
  };

  const handleRefund = (order: Order) => {
    const reason = window.prompt(`Enter Owner reason to REFUND Receipt #${order.receiptNumber}:`);
    if (!reason) return;
    voidOrRefundOrder(order.id, 'refunded', reason);
  };

  const handleExportCsv = () => {
    exportToCsv(
      `fi-marketing-sales-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Receipt #',
        'Date',
        'Customer',
        'Channel',
        'Items',
        'Subtotal',
        'Discount',
        'Discount Reason',
        'VAT',
        'Grand Total',
        'Amount Paid',
        'Payment Method',
        'Payment Status',
        'PO Number',
        'Status',
      ],
      filtered.map((o) => [
        `#${o.receiptNumber}`,
        o.date,
        o.customerName,
        o.channel,
        o.totalItemsSold,
        o.subtotal,
        o.discount,
        o.discountInfo?.reason ?? '',
        o.vatAmount,
        o.grandTotal,
        o.amountPaid,
        o.paymentMethod,
        o.paymentStatus,
        o.purchaseOrder?.poNumber ?? '',
        o.status,
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Sales</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Gas exchanges, refills, cylinder purchases, and rental/deposit receipts with live cylinder stock visibility.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV / Excel
          </Button>
          {onOpenPosMode && (
            <Button size="sm" onClick={onOpenPosMode}>
              <ShoppingCart className="h-4 w-4" />
              Open POS Mode
            </Button>
          )}
        </div>
      </div>

      {/* Pending Owner Approval Queue (Over-Limit Charge Sales / Discounts > 10%) */}
      {pendingApprovalOrders.length > 0 && currentUser?.role === 'owner' && (
        <Card className="border-amber-300 dark:border-amber-900/60">
          <CardHeader className="pb-2.5">
            <CardTitle className="text-sm flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <ShieldAlert className="h-4 w-4" />
              Pending Owner Approvals ({pendingApprovalOrders.length})
            </CardTitle>
            <CardDescription>
              Charge sales exceeding credit limits or staff discounts over 10% require your approval.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pendingApprovalOrders.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-sm">
                    #{o.receiptNumber} · {o.customerName} ({formatCurrency(o.grandTotal, settings.currencySymbol)})
                  </div>
                  <div className="text-muted-foreground mt-0.5">
                    {o.approvalReason || 'Requires Owner authorization'}
                    {o.purchaseOrder?.poNumber ? ` · PO #${o.purchaseOrder.poNumber}` : ''}
                    {o.discountInfo?.reason ? ` · Discount reason: ${o.discountInfo.reason}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => approvePendingOrder(o.id)}>
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRejectionError('');
                      setRejecting(o);
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted-foreground">Total Sales</div>
            <div className="text-lg font-bold mt-0.5 tabular-nums">
              {formatCurrency(totalSales, settings.currencySymbol)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">Completed gas sales</div>
          </div>
        </Card>

        <Card className="p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs text-muted-foreground">Amount Paid</div>
            <div className="text-lg font-bold tabular-nums">
              {formatCurrency(amountPaid, settings.currencySymbol)}
            </div>
            <div className="text-[11px] text-muted-foreground tabular-nums">
              {paidPct}% of total sales
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full bg-primary" style={{ width: `${paidPct}%` }} />
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
            <Clock className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs text-muted-foreground">Outstanding</div>
            <div className="text-lg font-bold tabular-nums">
              {formatCurrency(outstanding, settings.currencySymbol)}
            </div>
            <div className="text-[11px] text-muted-foreground tabular-nums">
              {outPct}% pending / B2B credit
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full bg-amber-500" style={{ width: `${outPct}%` }} />
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Receipt className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted-foreground">Transactions</div>
            <div className="text-lg font-bold mt-0.5 tabular-nums">{orders.length}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              {orders.filter((o) => o.status === 'draft').length} draft(s) ·{' '}
              {pendingApprovalOrders.length} pending
            </div>
          </div>
        </Card>
      </div>

      {/* Live Cylinder Stock Chart (Full vs Empty per Gas Product — Syncs live with Products & Inventory) */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Cylinder className="h-4 w-4 text-primary" />
                Live Cylinder Stock by Gas Product (Full vs. Empty)
              </CardTitle>
              <CardDescription>
                Automatically updates whenever you add gas products, log refills, or record sales in
                Products &amp; Inventory or POS Mode.
              </CardDescription>
            </div>
            <Badge variant="info" className="tabular-nums">
              {liveCylinderChartData.length} Active Gas Products
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="h-64 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={liveCylinderChartData}
              margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              barGap={6}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="shortName"
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
                width={36}
              />
              <Tooltip
                labelFormatter={(_, payload) => payload?.[0]?.payload?.name ?? ''}
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  borderColor: 'hsl(var(--border))',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="full" name="Full Tanks" fill="#073972" radius={[6, 6, 0, 0]} maxBarSize={36} />
              <Bar dataKey="empty" name="Empty Tanks" fill="#06B2BC" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Sales Table (Unified Users-Table Design) */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search sales, customer, PO #..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
            <TableFilterPopover
              attributes={filterAttributes}
              values={{ status: statusFilter, payment: paymentFilter, channel: channelFilter }}
              onChange={(attrId, val) => {
                if (attrId === 'status') setStatusFilter(val);
                else if (attrId === 'payment') setPaymentFilter(val);
                else if (attrId === 'channel') setChannelFilter(val);
              }}
              onClearAll={() => {
                setStatusFilter('all');
                setPaymentFilter('all');
                setChannelFilter('all');
              }}
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">
                <button
                  type="button"
                  onClick={() => toggleSort('receipt')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  Sale #
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Transaction</TableHead>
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
            {pagination.paginatedItems.map((o) => {
              const statusDot =
                o.status === 'completed'
                  ? 'bg-emerald-500'
                  : o.status === 'pending_approval' || o.status === 'draft'
                  ? 'bg-amber-500'
                  : 'bg-rose-500';
              const payDot =
                o.paymentStatus === 'paid'
                  ? 'bg-emerald-500'
                  : o.paymentStatus === 'partially_paid' ||
                    o.paymentStatus === 'pending_verification'
                  ? 'bg-amber-500'
                  : 'bg-rose-500';

              return (
                <TableRow key={o.id}>
                  <TableCell className="pl-4 font-mono text-xs font-semibold tabular-nums">
                    #{o.receiptNumber}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                    {o.date}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-sm">{o.customerName}</div>
                    {o.purchaseOrder?.poNumber && (
                      <div className="text-[11px] text-primary font-mono">
                        PO #{o.purchaseOrder.poNumber}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {o.totalItemsSold} tank(s) · {o.items[0]?.kind.replace(/_/g, ' ')}
                    {o.discount > 0 && (
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        Disc: -{formatCurrency(o.discount, settings.currencySymbol)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground capitalize whitespace-nowrap">
                      <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
                      {o.status.replace('_', ' ')}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground capitalize whitespace-nowrap">
                      <span className={`h-1.5 w-1.5 rounded-full ${payDot}`} />
                      {o.splitPayments && o.splitPayments.length > 1
                        ? `Split (${o.splitPayments.length})`
                        : o.paymentMethod.replace('_', ' ')}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-semibold text-sm tabular-nums whitespace-nowrap">
                    {formatCurrency(o.grandTotal, settings.currencySymbol)}
                  </TableCell>
                  <TableCell className="text-right pr-4 space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setPreviewOrder(o)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Receipt
                    </button>
                    {o.status === 'completed' && currentUser?.role === 'owner' && (
                      <button
                        type="button"
                        onClick={() => handleRefund(o)}
                        title="Refund / Void"
                        className="inline-flex items-center text-muted-foreground hover:text-destructive align-middle"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {pagination.paginatedItems.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-10">
                  No sales match your current filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <TablePagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          itemLabel="sales"
          onPageChange={pagination.setPage}
          className="rounded-b-xl"
        />
      </div>

      {rejecting && (
        <Dialog
          open
          title={`Reject order #${rejecting.receiptNumber}?`}
          description={`${rejecting.customerName} · ${formatCurrency(rejecting.grandTotal, settings.currencySymbol)}`}
          onOpenChange={() => setRejecting(null)}
        >
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            const reason = new FormData(event.currentTarget).get('reason');
            if (typeof reason !== 'string' || !reason.trim()) return;
            const result = rejectPendingOrder(rejecting.id, reason.trim());
            if (result.ok) setRejecting(null);
            else setRejectionError(result.error ?? 'Could not reject this order.');
          }}>
            <label className="block text-sm font-medium">
              Reason for rejection
              <Input name="reason" className="mt-1" required pattern=".*\S.*" />
            </label>
            {rejectionError && <p className="text-sm text-destructive" role="alert">{rejectionError}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
              <Button type="submit" variant="destructive">Reject order</Button>
            </div>
          </form>
        </Dialog>
      )}

      <ReceiptPreviewDialog
        order={previewOrder}
        payment={payments.find((p) => p.orderId === previewOrder?.id)}
        settings={settings}
        onClose={() => setPreviewOrder(null)}
      />
    </div>
  );
}
