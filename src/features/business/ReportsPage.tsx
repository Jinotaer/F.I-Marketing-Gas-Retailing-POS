import * as React from 'react';
import { Download, Info, Printer, Search } from 'lucide-react';
import { usePosStore } from '@/store/usePosStore';
import { computeFinancialSummary } from '@/lib/domain';
import { addDaysISO, exportToCsv, formatCurrency, getTodayISO } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { ForecastPage } from '@/features/forecast/ForecastPage';

type ReportTab =
  | 'financial'
  | 'sales'
  | 'purchases'
  | 'expenses'
  | 'inventory'
  | 'money'
  | 'forecast';

export function ReportsPage() {
  const { orders, payments, expenses, purchases, products, moneyAccounts, settings } = usePosStore();
  const [tab, setTab] = React.useState<ReportTab>('financial');
  const [search, setSearch] = React.useState('');
  const [showPct, setShowPct] = React.useState(true);

  const today = getTodayISO();
  const curStart = addDaysISO(today, -14);
  const prevStart = addDaysISO(today, -29);
  const prevEnd = addDaysISO(today, -15);

  const cur = React.useMemo(
    () => computeFinancialSummary(orders, payments, expenses, curStart, today),
    [orders, payments, expenses, curStart, today]
  );
  const prev = React.useMemo(
    () => computeFinancialSummary(orders, payments, expenses, prevStart, prevEnd),
    [orders, payments, expenses, prevStart, prevEnd]
  );

  const curGrossProfit = cur.grossSales - cur.cogs;
  const prevGrossProfit = prev.grossSales - prev.cogs;
  const q = search.trim().toLowerCase();

  const pctOfNet = (val: number, base: number) =>
    base > 0 ? `${((val / base) * 100).toFixed(1)}%` : '0.0%';

  const pnlRows = [
    { label: 'Gross Sales', tip: 'Completed gas sales before refunds', prev: prev.grossSales, cur: cur.grossSales, bold: false },
    { label: 'Less: Refunds / Deductions', tip: 'Owner-approved refunded orders', prev: -prev.refundedAmount, cur: -cur.refundedAmount, bold: false },
    { label: 'Net Sales', tip: 'Gross Sales minus Refunds', prev: prev.grossSales - prev.refundedAmount, cur: cur.grossSales - cur.refundedAmount, bold: true },
    { label: 'Cost of Goods Sold (COGS)', tip: 'Unit refill/gas cost × quantity sold', prev: prev.cogs, cur: cur.cogs, bold: false },
    { label: 'Gross Profit', tip: 'Net Sales minus COGS', prev: prevGrossProfit, cur: curGrossProfit, bold: true },
    { label: 'Operating Expenses', tip: 'Truck fuel, repairs, wages, overhead', prev: prev.operatingExpenses, cur: cur.operatingExpenses, bold: false },
    { label: 'Estimated Net Profit', tip: 'Gross Profit minus Operating Expenses', prev: prev.netIncome, cur: cur.netIncome, bold: true },
  ].filter((r) => !q || r.label.toLowerCase().includes(q));

  const salesRows = Object.entries(cur.productsSold)
    .map(([pid, row]) => ({ id: pid, ...row }))
    .filter((r) => !q || r.name.toLowerCase().includes(q));

  const purchaseRows = purchases.filter(
    (p) =>
      !q ||
      p.supplierName.toLowerCase().includes(q) ||
      p.productName.toLowerCase().includes(q)
  );

  const expenseRows = Object.entries(cur.expensesByCategory)
    .map(([cat, amt]) => ({ cat, amt }))
    .filter((r) => !q || r.cat.toLowerCase().includes(q));

  const inventoryRows = products
    .filter((p) => p.status === 'active')
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.cylinderSize.toLowerCase().includes(q));

  const moneyRows = moneyAccounts.filter(
    (a) => !q || a.name.toLowerCase().includes(q) || a.type.toLowerCase().includes(q)
  );

  const salesPage = usePagination(salesRows, 10);
  const purchasePage = usePagination(purchaseRows, 10);
  const expensePage = usePagination(expenseRows, 10);
  const inventoryPage = usePagination(inventoryRows, 10);
  const moneyPage = usePagination(moneyRows, 10);

  const handleExportCsv = () => {
    exportToCsv(
      `fi-marketing-${tab}-report-${today}.csv`,
      ['Metric', 'Previous Period', 'Current Period', 'Change'],
      pnlRows.map((r) => [r.label, r.prev.toFixed(2), r.cur.toFixed(2), (r.cur - r.prev).toFixed(2)])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Reports</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Financial Summary P&amp;L comparison, Sales, Purchases, Expenses, Inventory Valuation, Money Accounts, and Forecast.
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <Select
            aria-label="Report section"
            value={tab}
            onChange={(e) => {
              setTab(e.target.value as ReportTab);
              setSearch('');
            }}
            className="h-9 w-56 text-xs font-medium"
          >
            <option value="financial">Financial Summary (P&amp;L)</option>
            <option value="sales">Sales by Gas Product</option>
            <option value="purchases">Supplier Purchases</option>
            <option value="expenses">Operating Expenses</option>
            <option value="inventory">Gas Inventory Valuation</option>
            <option value="money">Money Accounts Position</option>
            <option value="forecast">Estimated Profit &amp; Forecast</option>
          </Select>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </Button>
          <Button size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {tab !== 'forecast' ? (
        <div className="rounded-xl border border-border bg-card">
          {/* Unified Users-Table Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search report rows..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>

            {tab === 'financial' ? (
              <div className="flex items-center gap-4 text-xs">
                <span className="text-muted-foreground tabular-nums hidden sm:inline">
                  {prevStart} – {prevEnd} vs {curStart} – {today}
                </span>
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showPct}
                    onChange={(e) => setShowPct(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  Show % of Net Sales
                </label>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground tabular-nums">
                Period: {curStart} to {today}
              </span>
            )}
          </div>

          {tab === 'financial' && (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Line Item</TableHead>
                  <TableHead className="text-right">Previous Period</TableHead>
                  <TableHead className="text-right">Current Period</TableHead>
                  {showPct && <TableHead className="text-right">% of Net Sales</TableHead>}
                  <TableHead className="text-right pr-4">Change</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pnlRows.map((row) => {
                  const delta = row.cur - row.prev;
                  return (
                    <TableRow key={row.label} className={row.bold ? 'bg-muted/25 font-semibold' : ''}>
                      <TableCell className="pl-4">
                        <span className="inline-flex items-center gap-1.5">
                          {row.label}
                          <span title={row.tip} className="text-muted-foreground/70 cursor-help">
                            <Info className="h-3.5 w-3.5" />
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(row.prev, settings.currencySymbol)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(row.cur, settings.currencySymbol)}
                      </TableCell>
                      {showPct && (
                        <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                          {pctOfNet(row.cur, cur.grossSales)}
                        </TableCell>
                      )}
                      <TableCell
                        className={`text-right pr-4 text-xs font-semibold tabular-nums ${
                          delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
                        }`}
                      >
                        {delta >= 0 ? '+' : ''}
                        {formatCurrency(delta, settings.currencySymbol)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          {tab === 'sales' && (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Gas Product</TableHead>
                    <TableHead className="text-right">Qty Sold</TableHead>
                    <TableHead className="text-right pr-4">Billed Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {salesPage.paginatedItems.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="pl-4 font-medium">{row.name}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {row.quantity} tanks
                      </TableCell>
                      <TableCell className="text-right pr-4 font-semibold tabular-nums">
                        {formatCurrency(row.revenue, settings.currencySymbol)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                page={salesPage.page}
                pageSize={salesPage.pageSize}
                totalItems={salesPage.totalItems}
                itemLabel="products"
                onPageChange={salesPage.setPage}
                className="rounded-b-xl"
              />
            </>
          )}

          {tab === 'purchases' && (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Date</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Gas Product</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right pr-4">Total Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {purchasePage.paginatedItems.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums">
                        {p.date}
                      </TableCell>
                      <TableCell className="font-medium">{p.supplierName}</TableCell>
                      <TableCell className="text-muted-foreground">{p.productName}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.quantity}</TableCell>
                      <TableCell className="text-right pr-4 font-semibold tabular-nums">
                        {formatCurrency(p.totalCost, settings.currencySymbol)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                page={purchasePage.page}
                pageSize={purchasePage.pageSize}
                totalItems={purchasePage.totalItems}
                itemLabel="purchases"
                onPageChange={purchasePage.setPage}
                className="rounded-b-xl"
              />
            </>
          )}

          {tab === 'expenses' && (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Category</TableHead>
                    <TableHead className="text-right pr-4">Total Spend</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expensePage.paginatedItems.map((r) => (
                    <TableRow key={r.cat}>
                      <TableCell className="pl-4 capitalize font-medium">
                        {r.cat.replace('_', ' ')}
                      </TableCell>
                      <TableCell className="text-right pr-4 font-semibold tabular-nums">
                        {formatCurrency(r.amt, settings.currencySymbol)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                page={expensePage.page}
                pageSize={expensePage.pageSize}
                totalItems={expensePage.totalItems}
                itemLabel="categories"
                onPageChange={expensePage.setPage}
                className="rounded-b-xl"
              />
            </>
          )}

          {tab === 'inventory' && (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Gas Product</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead>Full / Max</TableHead>
                    <TableHead>Empty / Max</TableHead>
                    <TableHead className="text-right">Cost Value</TableHead>
                    <TableHead className="text-right pr-4">Selling Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inventoryPage.paginatedItems.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="pl-4 font-medium">{p.name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {p.cylinderSize}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {p.currentFullQty} / {p.maxFullCapacity}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {p.currentEmptyQty} / {p.maxEmptyCapacity}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(p.currentFullQty * p.costPrice, settings.currencySymbol)}
                      </TableCell>
                      <TableCell className="text-right pr-4 font-semibold tabular-nums">
                        {formatCurrency(p.currentFullQty * p.sellPrice, settings.currencySymbol)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                page={inventoryPage.page}
                pageSize={inventoryPage.pageSize}
                totalItems={inventoryPage.totalItems}
                itemLabel="gas products"
                onPageChange={inventoryPage.setPage}
                className="rounded-b-xl"
              />
            </>
          )}

          {tab === 'money' && (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Account</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right pr-4">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {moneyPage.paginatedItems.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="pl-4 font-medium">{a.name}</TableCell>
                      <TableCell className="capitalize text-xs text-muted-foreground">
                        {a.type.replace('_', ' ')}
                      </TableCell>
                      <TableCell className="text-right pr-4 font-semibold tabular-nums">
                        {formatCurrency(a.balance, settings.currencySymbol)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                page={moneyPage.page}
                pageSize={moneyPage.pageSize}
                totalItems={moneyPage.totalItems}
                itemLabel="accounts"
                onPageChange={moneyPage.setPage}
                className="rounded-b-xl"
              />
            </>
          )}
        </div>
      ) : (
        <ForecastPage />
      )}
    </div>
  );
}
