import * as React from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  Box,
  Calculator,
  Calendar,
  Cylinder,
  Download,
  Info,
  Landmark,
  Printer,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { usePosStore } from '@/store/usePosStore';
import { computeFinancialSummary, getSpaceDiagnostics } from '@/lib/domain';
import { addDaysISO, formatCurrency, formatShortDate, getTodayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type PeriodKey = 'today' | 'yesterday' | 'last_week' | 'last_month' | 'ytd' | 'custom' | 'all_time';
type ChartGranularity = 'daily' | 'weekly';

interface OwnerDashboardPageProps {
  onOpenPosMode?: () => void;
  onOpenReports?: () => void;
}

export function OwnerDashboardPage({ onOpenPosMode, onOpenReports }: OwnerDashboardPageProps) {
  const { orders, payments, expenses, purchases, products, moneyAccounts, settings } = usePosStore();
  const [period, setPeriod] = React.useState<PeriodKey>('last_month');
  const [customStart, setCustomStart] = React.useState(() => addDaysISO(getTodayISO(), -14));
  const [customEnd, setCustomEnd] = React.useState(() => getTodayISO());
  const [granularity, setGranularity] = React.useState<ChartGranularity>('daily');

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
      case 'ytd':
        return { start: `${today.slice(0, 4)}-01-01`, end: today, label: `YTD (${today.slice(0, 4)})` };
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

  const receivedPurchasesTotal = React.useMemo(() => {
    return purchases
      .filter(
        (p) =>
          p.status === 'received' &&
          (!dateRange.start || p.date >= dateRange.start) &&
          (!dateRange.end || p.date <= dateRange.end)
      )
      .reduce((s, p) => s + p.totalCost, 0);
  }, [purchases, dateRange]);

  const grossProfit = Number((activeSummary.grossSales - activeSummary.cogs).toFixed(2));
  const totalMoneyBalance = moneyAccounts.reduce((s, a) => s + a.balance, 0);
  const inventoryValue = products
    .filter((p) => p.status === 'active')
    .reduce((s, p) => s + p.currentFullQty * p.costPrice, 0);
  const avgOrderValue =
    activeSummary.orderCount > 0 ? activeSummary.grossSales / activeSummary.orderCount : 0;

  const chartSeries = React.useMemo(() => {
    const completed = orders.filter((o) => o.status === 'completed');
    const byDate = new Map<string, number>();
    const daysBack = granularity === 'daily' ? 14 : 21;
    for (let i = daysBack - 1; i >= 0; i--) {
      byDate.set(addDaysISO(today, -i), 0);
    }
    for (const o of completed) {
      if (byDate.has(o.date)) {
        byDate.set(o.date, (byDate.get(o.date) ?? 0) + o.grandTotal);
      }
    }
    if (granularity === 'daily') {
      return Array.from(byDate.entries()).map(([date, revenue]) => ({
        label: date.slice(5),
        fullDate: date,
        revenue: Math.round(revenue),
      }));
    }
    const entries = Array.from(byDate.entries());
    const weeks: Array<{ label: string; fullDate: string; revenue: number }> = [];
    for (let w = 0; w < 3; w++) {
      const slice = entries.slice(w * 7, (w + 1) * 7);
      if (slice.length === 0) continue;
      weeks.push({
        label: `Wk ${w + 1}`,
        fullDate: `${slice[0][0]} to ${slice[slice.length - 1][0]}`,
        revenue: Math.round(slice.reduce((sum, [, v]) => sum + v, 0)),
      });
    }
    return weeks;
  }, [orders, granularity, today]);

  const bestSelling = React.useMemo(() => {
    return products
      .filter((p) => p.status === 'active')
      .map((p) => ({
        product: p,
        soldQty: activeSummary.productsSold[p.id]?.quantity ?? 0,
        revenue: activeSummary.productsSold[p.id]?.revenue ?? 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [products, activeSummary]);

  const lowStockProducts = React.useMemo(() => {
    return products.filter((p) => {
      if (p.status !== 'active') return false;
      const d = getSpaceDiagnostics(p);
      return d.isLowFullStock || d.hasMissingTankAlert || d.isEmptyOverflow;
    });
  }, [products]);

  const handleExportCsv = () => {
    const rows = [
      ['Receipt #', 'Date', 'Customer', 'Channel', 'Items', 'Subtotal', 'VAT', 'Grand Total', 'Payment', 'Status'],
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
        o.status,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fi-marketing-dashboard-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // 10 Financial KPI Cards (5x2 grid inspired by GrowNegosyo Dashboard)
  const kpiCards = [
    {
      label: 'Total Sales',
      value: formatCurrency(activeSummary.grossSales, settings.currencySymbol),
      sub: 'Completed net gas sales',
      tip: 'Sum of all completed counter, phone, and delivery gas sales in period.',
      icon: TrendingUp,
      tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    },
    {
      label: 'Total Purchases',
      value: formatCurrency(receivedPurchasesTotal, settings.currencySymbol),
      sub: 'Received plant restocks',
      tip: 'Total supplier gas refill and cylinder purchases marked Received.',
      icon: ShoppingBag,
      tint: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
    },
    {
      label: 'Operating Expenses',
      value: formatCurrency(activeSummary.operatingExpenses, settings.currencySymbol),
      sub: 'Fuel, repairs, wages',
      tip: 'Total operating expenses recorded during the selected period.',
      icon: ReceiptText,
      tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    },
    {
      label: 'Cost of Goods Sold',
      value: formatCurrency(activeSummary.cogs, settings.currencySymbol),
      sub: 'Gas & refill unit COGS',
      tip: 'Sum of unit cost × quantity sold across completed gas orders.',
      icon: Calculator,
      tint: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
    {
      label: 'Gross Profit',
      value: formatCurrency(grossProfit, settings.currencySymbol),
      sub: 'Sales minus COGS',
      tip: 'Total Sales − Cost of Goods Sold.',
      icon: BarChart3,
      tint: 'bg-primary/10 text-primary',
    },
    {
      label: 'Estimated Net Profit',
      value: formatCurrency(activeSummary.netIncome, settings.currencySymbol),
      sub: 'Gross Profit − OpEx',
      tip: 'Gross Profit − Operating Expenses − Refunds.',
      icon: Wallet,
      tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    },
    {
      label: 'Money Balance',
      value: formatCurrency(totalMoneyBalance, settings.currencySymbol),
      sub: 'Cash, Bank & E-Wallets',
      tip: 'Combined liquid balance across all active Money Accounts.',
      icon: Landmark,
      tint: 'bg-[#0684C6]/10 text-[#0684C6]',
    },
    {
      label: 'Inventory Value',
      value: formatCurrency(inventoryValue, settings.currencySymbol),
      sub: 'Full tanks × unit cost',
      tip: 'Current Full Stock quantity multiplied by unit cost across all active gases.',
      icon: Box,
      tint: 'bg-[#06B2BC]/10 text-[#066D74] dark:text-[#4ADCE5]',
    },
    {
      label: 'Sales Transactions',
      value: String(activeSummary.orderCount),
      sub: `${activeSummary.totalItemsSold} cylinders sold`,
      tip: 'Count of completed sequential receipts in period.',
      icon: ShoppingCart,
      tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
    },
    {
      label: 'Average Order Value',
      value: formatCurrency(avgOrderValue, settings.currencySymbol),
      sub: 'Net Sales ÷ Transactions',
      tip: 'Average revenue per completed gas receipt.',
      icon: Cylinder,
      tint: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Dashboard</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            F.I Marketing Gas Retailing · Asia/Manila · PHP ({settings.currencySymbol})
          </p>
        </div>

        <div className="no-print grid grid-cols-2 gap-2 max-sm:w-full sm:flex sm:flex-wrap sm:items-center">
          {onOpenReports && (
            <Button variant="outline" size="sm" onClick={onOpenReports}>
              <BarChart3 className="h-3.5 w-3.5" />
              Explore Reports
            </Button>
          )}
          {onOpenPosMode && (
            <Button variant="outline" size="sm" className="border-primary text-primary hover:bg-primary/5" onClick={onOpenPosMode}>
              <ShoppingCart className="h-3.5 w-3.5" />
              POS Mode
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            PDF
          </Button>
          <Button size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Period Filter Bar */}
      <Card>
        <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            <div className="grid w-full grid-cols-4 items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs sm:inline-flex sm:w-auto sm:flex-wrap">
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
                  className={`rounded-md px-0.5 py-2 font-medium transition-colors sm:px-2.5 sm:py-1.5 ${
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
              <div className="inline-flex flex-wrap items-center gap-1.5">
                <Input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-8 w-36 text-xs"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-8 w-36 text-xs"
                />
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground px-2">
                <Calendar className="h-3.5 w-3.5" />
                <span>{dateRange.label}</span>
              </div>
            )}
          </div>

          <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`rounded-md px-2.5 py-1 font-medium ${
                granularity === 'daily' ? 'bg-card text-foreground border border-border' : 'text-muted-foreground'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setGranularity('weekly')}
              className={`rounded-md px-2.5 py-1 font-medium ${
                granularity === 'weekly' ? 'bg-card text-foreground border border-border' : 'text-muted-foreground'
              }`}
            >
              Weekly
            </button>
          </div>
        </CardContent>
      </Card>

      {/* 10 Financial KPI Cards (5x2 Grid) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${kpi.tint}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span title={kpi.tip} className="text-muted-foreground/70 hover:text-foreground cursor-help">
                  <Info className="h-3.5 w-3.5" />
                </span>
              </div>
              <div>
                <div className="text-xs font-medium text-muted-foreground">{kpi.label}</div>
                <div className="text-lg font-bold tracking-tight mt-0.5">{kpi.value}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{kpi.sub}</div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Revenue Chart + Top Selling Gas Products */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle>Sales &amp; Revenue Trend</CardTitle>
            <CardDescription>
              {granularity === 'daily' ? 'Last 14 days completed gas sales' : 'Last 3 weeks completed gas sales'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="h-60 w-full text-primary">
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
                    formatter={(value: number) => [formatCurrency(value, settings.currencySymbol), 'Sales']}
                    labelFormatter={(_l, payload) => payload?.[0]?.payload?.fullDate ?? ''}
                  />
                  <Bar dataKey="revenue" fill="currentColor" radius={[6, 6, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle>Top Selling Gas Products</CardTitle>
            <CardDescription>Ranked by revenue with live Full / Empty tank counts</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border/70">
            {bestSelling.map(({ product, soldQty, revenue }) => (
              <div key={product.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">
                    {product.name} ({product.cylinderSize})
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Full {product.currentFullQty}/{product.maxFullCapacity} · Empty{' '}
                    {product.currentEmptyQty}/{product.maxEmptyCapacity}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold">{formatCurrency(revenue, settings.currencySymbol)}</div>
                  <div className="text-[11px] text-muted-foreground">{soldQty} tanks</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Operational Tables: Low Stock Alerts + Balance Per Account */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Low Stock &amp; Cylinder Space Alerts ({lowStockProducts.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Gas Product</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Full / Max</TableHead>
                  <TableHead>Empty / Max</TableHead>
                  <TableHead className="text-right">Alert</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowStockProducts.map((p) => {
                  const d = getSpaceDiagnostics(p);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="text-xs">{p.cylinderSize}</TableCell>
                      <TableCell className="font-semibold">
                        {p.currentFullQty} / {p.maxFullCapacity}
                      </TableCell>
                      <TableCell>
                        {p.currentEmptyQty} / {p.maxEmptyCapacity}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant={d.hasMissingTankAlert || d.isEmptyOverflow ? 'destructive' : 'warning'}>
                          {d.hasMissingTankAlert
                            ? `Missing ${d.missingTanks}`
                            : d.isEmptyOverflow
                            ? 'Empty Overflow'
                            : 'Low Stock'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {lowStockProducts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-6">
                      All gas cylinder spaces are balanced with healthy stock levels.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Balance per Money Account</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Account</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Current Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {moneyAccounts.map((acc) => (
                  <TableRow key={acc.id}>
                    <TableCell className="font-medium text-sm">{acc.name}</TableCell>
                    <TableCell className="text-xs capitalize text-muted-foreground">
                      {acc.type.replace('_', ' ')}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatCurrency(acc.balance, settings.currencySymbol)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
