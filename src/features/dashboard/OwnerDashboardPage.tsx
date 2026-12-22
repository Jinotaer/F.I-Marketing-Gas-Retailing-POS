import * as React from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import {
  Calendar,
  CreditCard,
  Cylinder,
  Download,
  Plus,
  Printer,
  ReceiptText,
  Search,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { DailyExpense } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { computeFinancialSummary } from '@/lib/domain';
import { addDaysISO, formatCurrency, formatShortDate, getTodayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type PeriodKey = 'today' | 'yesterday' | 'last_week' | 'last_month' | 'ytd' | 'custom' | 'all_time';
type ChartGranularity = 'daily' | 'weekly';

export function OwnerDashboardPage() {
  const { orders, payments, expenses, products, settings, addExpense } = usePosStore();
  const [period, setPeriod] = React.useState<PeriodKey>('last_month');
  const [customStart, setCustomStart] = React.useState(() => addDaysISO(getTodayISO(), -14));
  const [customEnd, setCustomEnd] = React.useState(() => getTodayISO());
  const [granularity, setGranularity] = React.useState<ChartGranularity>('daily');
  const [orderSearch, setOrderSearch] = React.useState('');

  // Daily expense modal & form
  const [showExpenseModal, setShowExpenseModal] = React.useState(false);
  const [expCategory, setExpCategory] = React.useState<DailyExpense['category']>('truck_fuel');
  const [expDesc, setExpDesc] = React.useState('');
  const [expAmount, setExpAmount] = React.useState('');

  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);

  const dateRange = React.useMemo(() => {
    switch (period) {
      case 'today':
        return { start: today, end: today, label: formatShortDate(today) };
      case 'yesterday':
        return { start: yesterday, end: yesterday, label: formatShortDate(yesterday) };
      case 'last_week':
        return {
          start: addDaysISO(today, -7),
          end: today,
          label: `${formatShortDate(addDaysISO(today, -7))} to ${formatShortDate(today)}`,
        };
      case 'last_month':
        return {
          start: addDaysISO(today, -30),
          end: today,
          label: `${formatShortDate(addDaysISO(today, -30))} to ${formatShortDate(today)}`,
        };
      case 'ytd': {
        const ytdStart = `${today.slice(0, 4)}-01-01`;
        return { start: ytdStart, end: today, label: `YTD (${today.slice(0, 4)})` };
      }
      case 'custom':
        return {
          start: customStart,
          end: customEnd,
          label: `${formatShortDate(customStart)} to ${formatShortDate(customEnd)}`,
        };
      case 'all_time':
        return { start: undefined, end: undefined, label: 'All-Time Records' };
    }
  }, [period, today, yesterday, customStart, customEnd]);

  const activeSummary = React.useMemo(
    () => computeFinancialSummary(orders, payments, expenses, dateRange.start, dateRange.end),
    [orders, payments, expenses, dateRange]
  );

  // Channel split (Walk-in Counter vs B2B Delivery)
  const channelSplit = React.useMemo(() => {
    const filtered = orders.filter(
      (o) =>
        o.status === 'completed' &&
        (!dateRange.start || o.date >= dateRange.start) &&
        (!dateRange.end || o.date <= dateRange.end)
    );
    const counter = filtered
      .filter((o) => o.channel === 'counter')
      .reduce((s, o) => s + o.grandTotal, 0);
    const delivery = filtered
      .filter((o) => o.channel === 'delivery')
      .reduce((s, o) => s + o.grandTotal, 0);
    return { counter, delivery };
  }, [orders, dateRange]);

  // Revenue chart series built strictly from real orders
  const chartSeries = React.useMemo(() => {
    const completed = orders.filter((o) => o.status === 'completed');
    const byDate = new Map<string, { revenue: number; counter: number; delivery: number }>();

    const daysBack = granularity === 'daily' ? 14 : 21;
    for (let i = daysBack - 1; i >= 0; i--) {
      const d = addDaysISO(today, -i);
      byDate.set(d, { revenue: 0, counter: 0, delivery: 0 });
    }

    for (const o of completed) {
      const bucket = byDate.get(o.date);
      if (bucket) {
        bucket.revenue += o.grandTotal;
        if (o.channel === 'counter') bucket.counter += o.grandTotal;
        else bucket.delivery += o.grandTotal;
      }
    }

    if (granularity === 'daily') {
      return Array.from(byDate.entries()).map(([date, val]) => ({
        label: date.slice(5),
        fullDate: date,
        revenue: Math.round(val.revenue),
      }));
    }

    // Group into 3 weekly buckets
    const entries = Array.from(byDate.entries());
    const weeks: Array<{ label: string; fullDate: string; revenue: number }> = [];
    for (let w = 0; w < 3; w++) {
      const slice = entries.slice(w * 7, (w + 1) * 7);
      if (slice.length === 0) continue;
      const rev = slice.reduce((sum, [, v]) => sum + v.revenue, 0);
      weeks.push({
        label: `Wk ${w + 1}`,
        fullDate: `${slice[0][0]} to ${slice[slice.length - 1][0]}`,
        revenue: Math.round(rev),
      });
    }
    return weeks;
  }, [orders, granularity, today]);

  // Order status breakdown for Track Order Status section
  const statusCounts = React.useMemo(() => {
    const paid = orders.filter((o) => o.status === 'completed' && o.paymentStatus === 'paid').length;
    const pending = orders.filter(
      (o) => o.status === 'completed' && o.paymentStatus === 'pending_verification'
    ).length;
    const credit = orders.filter(
      (o) => o.status === 'completed' && o.paymentStatus === 'unpaid_credit'
    ).length;
    const returned = orders.filter((o) => o.status !== 'completed').length;
    const total = Math.max(1, paid + pending + credit + returned);
    return { paid, pending, credit, returned, total };
  }, [orders]);

  const filteredOrders = React.useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders
      .filter((o) => {
        if (!q) return true;
        return (
          String(o.receiptNumber).includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.paymentMethod.toLowerCase().includes(q)
        );
      })
      .slice(0, 7);
  }, [orders, orderSearch]);

  const bestSellingList = React.useMemo(() => {
    return products
      .map((p) => ({
        product: p,
        soldQty: activeSummary.productsSold[p.id]?.quantity ?? 0,
        revenue: activeSummary.productsSold[p.id]?.revenue ?? 0,
      }))
      .sort((a, b) => b.soldQty - a.soldQty)
      .slice(0, 7);
  }, [products, activeSummary]);

  const profitMarginPct =
    activeSummary.grossSales > 0
      ? ((activeSummary.netIncome / activeSummary.grossSales) * 100).toFixed(1)
      : '0.0';

  const handleExportCsv = () => {
    const rows = [
      ['Receipt #', 'Date', 'Customer', 'Channel', 'Items Sold', 'Subtotal', 'VAT', 'Grand Total', 'Payment Method', 'Payment Status', 'Order Status'],
      ...orders.map((o) => [
        o.receiptNumber,
        o.date,
        `"${o.customerName}"`,
        o.channel,
        o.totalItemsSold,
        o.subtotal.toFixed(2),
        o.vatAmount.toFixed(2),
        o.grandTotal.toFixed(2),
        o.paymentMethod,
        o.paymentStatus,
        o.status,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fi-marketing-sales-report-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount) || 0;
    if (amt <= 0 || !expDesc.trim()) return;
    addExpense({
      date: today,
      category: expCategory,
      description: expDesc.trim(),
      amount: amt,
    });
    setExpDesc('');
    setExpAmount('');
    setShowExpenseModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Header Row (Shadcn Sales Dashboard style) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Sales Dashboard</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track gross sales, real net income, cylinder space levels, and receipt settlement status.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {/* Segmented Period Picker */}
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5 text-xs">
            {(
              [
                ['today', 'Today'],
                ['yesterday', 'Yesterday'],
                ['last_week', '7d'],
                ['last_month', '30d'],
                ['ytd', 'YTD'],
                ['custom', 'Custom'],
                ['all_time', 'All-Time'],
              ] as Array<[PeriodKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                  period === key
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {period === 'custom' ? (
            <div className="inline-flex items-center gap-1.5">
              <Input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 w-36 text-xs"
                aria-label="Start date"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <Input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 w-36 text-xs"
                aria-label="End date"
              />
            </div>
          ) : (
            <div className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 h-9 text-xs text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              <span>{dateRange.label}</span>
            </div>
          )}

          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            PDF
          </Button>
          <Button size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
        </div>
      </div>

      {/* Row 1: Asymmetric 7/5 Split — Revenue Chart + 2x2 KPI Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Revenue Chart Card */}
        <Card className="xl:col-span-7 flex flex-col justify-between">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Revenue Chart</CardTitle>
                <CardDescription>
                  {granularity === 'daily' ? 'Last 14 days billed sales' : 'Last 3 weeks billed sales'}
                </CardDescription>
              </div>
              <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setGranularity('daily')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    granularity === 'daily'
                      ? 'bg-card text-foreground border border-border'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() => setGranularity('weekly')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    granularity === 'weekly'
                      ? 'bg-card text-foreground border border-border'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Weekly
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-8 pt-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                  Walk-In Counter
                </div>
                <div className="text-xl font-bold mt-0.5">
                  {formatCurrency(channelSplit.counter, settings.currencySymbol)}
                </div>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-[#0684C6]" />
                  B2B Delivery
                </div>
                <div className="text-xl font-bold text-[#0684C6] dark:text-[#38BDF8] mt-0.5">
                  {formatCurrency(channelSplit.delivery, settings.currencySymbol)}
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="h-52 w-full text-primary">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartSeries} barCategoryGap="24%">
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value: number) => [
                      formatCurrency(value, settings.currencySymbol),
                      'Billed Sales',
                    ]}
                    labelFormatter={(_label, payload) =>
                      payload?.[0]?.payload?.fullDate ?? ''
                    }
                  />
                  <Bar
                    dataKey="revenue"
                    fill="currentColor"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* 2x2 KPI Grid */}
        <div className="xl:col-span-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Gross Sales</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-muted/40 text-muted-foreground">
                  <Wallet className="h-4 w-4" />
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-2xl font-bold tracking-tight">
                {formatCurrency(activeSummary.grossSales, settings.currencySymbol)}
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {activeSummary.totalItemsSold} units sold
                </span>
                <span>{activeSummary.orderCount} orders</span>
              </div>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Net Income</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-muted/40 text-muted-foreground">
                  <TrendingUp className="h-4 w-4" />
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-2xl font-bold tracking-tight">
                {formatCurrency(activeSummary.netIncome, settings.currencySymbol)}
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span
                  className={
                    activeSummary.netIncome >= 0
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'text-destructive font-medium'
                  }
                >
                  {profitMarginPct}% net margin
                </span>
                <span>After COGS</span>
              </div>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Operating Expenses</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-muted/40 text-muted-foreground">
                  <ReceiptText className="h-4 w-4" />
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-2xl font-bold tracking-tight">
                {formatCurrency(activeSummary.operatingExpenses, settings.currencySymbol)}
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Fuel, repairs, wages</span>
                <span>COGS {formatCurrency(activeSummary.cogs, settings.currencySymbol)}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Unpaid B2B Credit</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-muted/40 text-muted-foreground">
                  <CreditCard className="h-4 w-4" />
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-2xl font-bold tracking-tight">
                {formatCurrency(activeSummary.unpaidCredit, settings.currencySymbol)}
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="text-amber-600 dark:text-amber-400 font-medium">
                  Pending {formatCurrency(activeSummary.pendingVerification, settings.currencySymbol)}
                </span>
                <span>Collected {formatCurrency(activeSummary.cashCollected, settings.currencySymbol)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Row 2: Best Selling Products & Cylinder Spaces (5 cols) + Track Order Status (7 cols) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Best Selling Products & Live Space Snapshot */}
        <Card className="xl:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle>Best Selling Products</CardTitle>
            <CardDescription>Top-selling gas cylinders and live Full / Empty space counts</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border/70">
            {bestSellingList.map(({ product, soldQty }) => (
              <div key={product.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-foreground">
                    <Cylinder className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{product.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {product.trackCylinderSpace && product.maxFullCapacity > 0
                        ? `Full ${product.currentFullQty}/${product.maxFullCapacity} · Empty ${product.currentEmptyQty}/${product.maxEmptyCapacity}`
                        : product.unitLabel}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold">{soldQty} sold</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Track Order Status & Receipts Table */}
        <Card className="xl:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle>Track Order Status</CardTitle>
            <CardDescription>Settlement progress across all sequential POS receipts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* 4 Horizontal Progress Bars (Shadcn UI Kit style) */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: 'Paid', count: statusCounts.paid },
                { label: 'Pending Proof', count: statusCounts.pending },
                { label: 'Unpaid Credit', count: statusCounts.credit },
                { label: 'Refund / Void', count: statusCounts.returned },
              ].map((s) => {
                const pct = Math.round((s.count / statusCounts.total) * 100);
                return (
                  <div key={s.label} className="space-y-1.5">
                    <div className="text-2xl font-bold leading-none">{s.count}</div>
                    <div className="text-xs text-muted-foreground flex items-center justify-between">
                      <span>{s.label}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${Math.max(pct, s.count > 0 ? 6 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Filter Input */}
            <div className="relative max-w-xs">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Filter receipts or customer..."
                className="pl-8 h-8 text-xs"
              />
            </div>

            {/* Orders Table */}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Customer Name</TableHead>
                  <TableHead>Qty Items</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.map((o) => {
                  const statusVariant =
                    o.status !== 'completed'
                      ? 'destructive'
                      : o.paymentStatus === 'paid'
                      ? 'success'
                      : o.paymentStatus === 'pending_verification'
                      ? 'warning'
                      : 'info';
                  const dotColor =
                    statusVariant === 'success'
                      ? 'bg-emerald-500'
                      : statusVariant === 'warning'
                      ? 'bg-amber-500'
                      : statusVariant === 'destructive'
                      ? 'bg-red-500'
                      : 'bg-sky-500';
                  const statusLabel =
                    o.status !== 'completed'
                      ? o.status
                      : o.paymentStatus === 'paid'
                      ? 'Completed'
                      : o.paymentStatus === 'pending_verification'
                      ? 'Pending Proof'
                      : 'B2B Credit';

                  return (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono text-xs font-medium">#{o.receiptNumber}</TableCell>
                      <TableCell className="font-medium text-sm">{o.customerName}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {o.totalItemsSold} {o.totalItemsSold === 1 ? 'Item' : 'Items'}
                      </TableCell>
                      <TableCell className="font-semibold text-sm">
                        {formatCurrency(o.grandTotal, settings.currencySymbol)}
                      </TableCell>
                      <TableCell className="text-xs capitalize text-muted-foreground">
                        {o.paymentMethod.replace('_', ' ')}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant}>
                          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                          {statusLabel}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filteredOrders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-6">
                      No receipts match &ldquo;{orderSearch}&rdquo;. Clear the filter to view recent orders.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Operating Expenses Ledger */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Operating Expenses</CardTitle>
              <CardDescription>
                Daily fuel, truck repairs, on-call wages, and refill costs deducted from Net Income.
              </CardDescription>
            </div>
            <Button size="sm" className="no-print" onClick={() => setShowExpenseModal(true)}>
              <Plus className="h-4 w-4" />
              Add Expense
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Recorded By</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.slice(0, 6).map((ex) => (
                <TableRow key={ex.id}>
                  <TableCell className="text-xs text-muted-foreground">{ex.date}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {ex.category.replace('_', ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">{ex.description}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{ex.recordedBy}</TableCell>
                  <TableCell className="text-right font-semibold">
                    {formatCurrency(ex.amount, settings.currencySymbol)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Add Operating Expense Modal */}
      <Dialog
        open={showExpenseModal}
        onOpenChange={setShowExpenseModal}
        title="Add Operating Expense"
        description="Deducted automatically from Net Income for today's records."
      >
        <form onSubmit={handleAddExpense} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Category</label>
            <Select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as DailyExpense['category'])}
              aria-label="Expense category"
            >
              <option value="truck_fuel">Truck Fuel</option>
              <option value="truck_repairs">Truck Repairs</option>
              <option value="wages">Staff Wages</option>
              <option value="refill_cost">Refill / Plant Cost</option>
              <option value="other">Other Expense</option>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Description</label>
            <Input
              placeholder="e.g., Diesel refill for Delivery Truck"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">
              Amount ({settings.currencySymbol})
            </label>
            <Input
              type="number"
              min={1}
              placeholder="0.00"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowExpenseModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Expense</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
