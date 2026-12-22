import * as React from 'react';
import {
  CheckCircle2,
  ChevronsUpDown,
  CircleDot,
  FolderKanban,
  Paperclip,
  Plus,
  ReceiptText,
  Search,
} from 'lucide-react';
import type { DailyExpense } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { formatCurrency, getTodayISO } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';

function mapCategoryNameToCode(name: string): DailyExpense['category'] {
  const lower = name.toLowerCase();
  if (lower.includes('fuel') || lower.includes('diesel')) return 'truck_fuel';
  if (lower.includes('repair') || lower.includes('maint')) return 'truck_repairs';
  if (lower.includes('wage') || lower.includes('salar')) return 'wages';
  if (lower.includes('refill') || lower.includes('plant')) return 'refill_cost';
  return 'other';
}

export function ExpensesPage() {
  const {
    expenses,
    businessCategories,
    moneyAccounts,
    settings,
    addExpense,
    markExpensePaid,
  } = usePosStore();

  const [showModal, setShowModal] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState('all');
  const [paymentFilter, setPaymentFilter] = React.useState<
    'all' | 'paid' | 'partially_paid' | 'unpaid'
  >('all');
  const [sort, setSort] = React.useState<{ key: 'date' | 'amount'; dir: 'asc' | 'desc' }>({
    key: 'date',
    dir: 'desc',
  });
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Add Expense Modal fields (2-column GrowNegosyo-inspired, native F.I. Marketing design)
  const expenseCategories = React.useMemo(
    () => businessCategories.filter((c) => c.kind === 'expenses' && c.status === 'active'),
    [businessCategories]
  );

  const [expDate, setExpDate] = React.useState(getTodayISO());
  const [selectedCatName, setSelectedCatName] = React.useState(
    expenseCategories[0]?.name ?? 'Truck Fuel'
  );
  const [description, setDescription] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [amountInput, setAmountInput] = React.useState('');
  const [paymentStatus, setPaymentStatus] = React.useState<'paid' | 'partially_paid' | 'unpaid'>(
    'paid'
  );
  const [partialPaidInput, setPartialPaidInput] = React.useState('');
  const [accountId, setAccountId] = React.useState(moneyAccounts[0]?.id ?? 'acc_cash');
  const [paymentMethod, setPaymentMethod] = React.useState<'cash' | 'bank_transfer' | 'e_wallet'>(
    'cash'
  );
  const [receiptName, setReceiptName] = React.useState('');

  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

  const filterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'status',
        label: 'Payment Status',
        icon: CircleDot,
        options: [
          { value: 'paid', label: 'Fully Paid', dotColor: 'bg-emerald-500' },
          { value: 'partially_paid', label: 'Partially Paid', dotColor: 'bg-amber-500' },
          { value: 'unpaid', label: 'Not Yet Paid', dotColor: 'bg-rose-500' },
        ],
      },
      {
        id: 'category',
        label: 'Category',
        icon: FolderKanban,
        options: [
          ...expenseCategories.map((c) => ({ value: c.name.toLowerCase(), label: c.name })),
          { value: 'other', label: 'Other' },
        ],
      },
    ],
    [expenseCategories]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = expenses.filter((e) => {
      const catLabel = (e.categoryName ?? e.category.replace('_', ' ')).toLowerCase();
      if (categoryFilter !== 'all' && !catLabel.includes(categoryFilter)) return false;
      if (paymentFilter !== 'all' && e.paymentStatus !== paymentFilter) return false;
      if (!q) return true;
      return (
        e.description.toLowerCase().includes(q) ||
        catLabel.includes(q) ||
        (e.notes ?? '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const cmp =
        sort.key === 'date' ? a.date.localeCompare(b.date) : a.amount - b.amount;
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [expenses, query, categoryFilter, paymentFilter, sort]);

  const pagination = usePagination(filtered, 10);

  const toggleSort = (key: 'date' | 'amount') => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
    );
  };

  const parsedTotal = Math.max(0, Number(amountInput) || 0);
  const computedPaid =
    paymentStatus === 'paid'
      ? parsedTotal
      : paymentStatus === 'partially_paid'
      ? Math.min(parsedTotal, Math.max(0, Number(partialPaidInput) || 0))
      : 0;
  const computedRemaining = Math.max(0, parsedTotal - computedPaid);

  const openAddModal = () => {
    setExpDate(getTodayISO());
    setSelectedCatName(expenseCategories[0]?.name ?? 'Truck Fuel');
    setDescription('');
    setNotes('');
    setAmountInput('');
    setPaymentStatus('paid');
    setPartialPaidInput('');
    setAccountId(moneyAccounts[0]?.id ?? 'acc_cash');
    setPaymentMethod('cash');
    setReceiptName('');
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedTotal <= 0 || !description.trim()) return;
    const res = addExpense({
      date: expDate,
      category: mapCategoryNameToCode(selectedCatName),
      categoryName: selectedCatName,
      description: description.trim(),
      amount: parsedTotal,
      amountPaid: computedPaid,
      paymentStatus,
      paymentMethod,
      accountId,
      notes: notes.trim() || undefined,
      receiptName: receiptName || undefined,
    });
    if (res.ok) {
      setNotice({
        type: 'success',
        text: `Saved expense "${description.trim()}" (${formatCurrency(parsedTotal, settings.currencySymbol)}).`,
      });
      setShowModal(false);
    } else {
      setNotice({ type: 'error', text: res.error ?? 'Could not save expense.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Expenses</h1>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Total operating expenses: {formatCurrency(totalExpenses, settings.currencySymbol)}{' '}
            (includes unpaid recorded expenses).
          </p>
        </div>
        <Button size="sm" onClick={openAddModal}>
          <Plus className="h-4 w-4" />
          Add Expense
        </Button>
      </div>

      {notice && (
        <Alert variant={notice.type === 'error' ? 'destructive' : 'success'}>
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <div>{notice.text}</div>
        </Alert>
      )}

      {/* Expenses Table (Matches Users Table Design) */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search expenses..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
            <TableFilterPopover
              attributes={filterAttributes}
              values={{ status: paymentFilter, category: categoryFilter }}
              onChange={(attrId, val) => {
                if (attrId === 'status') {
                  setPaymentFilter(val as 'all' | 'paid' | 'partially_paid' | 'unpaid');
                } else if (attrId === 'category') {
                  setCategoryFilter(val);
                }
              }}
              onClearAll={() => {
                setPaymentFilter('all');
                setCategoryFilter('all');
              }}
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-24 pl-4">ID</TableHead>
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
              <TableHead>Category</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Account</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('amount')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors ml-auto"
                >
                  Amount
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead className="text-right pr-4">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.paginatedItems.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="text-center py-10 text-sm text-muted-foreground">
                  No expenses match your filter.
                </TableCell>
              </TableRow>
            ) : (
              pagination.paginatedItems.map((ex, idx) => {
                const rowNum = (pagination.page - 1) * pagination.pageSize + idx + 1;
                const code = `EXP-${String(rowNum).padStart(3, '0')}`;
                const accName =
                  moneyAccounts.find((a) => a.id === ex.accountId)?.name ?? 'Cash on Hand';
                const statusMeta =
                  ex.paymentStatus === 'paid'
                    ? { label: 'Paid', dot: 'bg-emerald-500' }
                    : ex.paymentStatus === 'partially_paid'
                    ? { label: 'Partial', dot: 'bg-amber-500' }
                    : { label: 'Unpaid', dot: 'bg-rose-500' };
                const catDisplay =
                  ex.categoryName ??
                  ex.category.replace('_', ' ').replace(/\b\w/g, (m) => m.toUpperCase());

                return (
                  <TableRow key={ex.id}>
                    <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums">
                      {code}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {ex.date}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-foreground">
                      {catDisplay}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium text-foreground">{ex.description}</div>
                      {(ex.notes || ex.receiptName) && (
                        <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                          {ex.notes && <span>{ex.notes}</span>}
                          {ex.receiptName && (
                            <span className="inline-flex items-center gap-1 text-primary">
                              <Paperclip className="h-3 w-3" />
                              {ex.receiptName}
                            </span>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{accName}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground whitespace-nowrap">
                        <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                        {statusMeta.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-sm tabular-nums whitespace-nowrap">
                      {formatCurrency(ex.amount, settings.currencySymbol)}
                    </TableCell>
                    <TableCell className="text-right pr-4 whitespace-nowrap">
                      {ex.paymentStatus !== 'paid' ? (
                        <button
                          type="button"
                          onClick={() => {
                            markExpensePaid(ex.id);
                            setNotice({
                              type: 'success',
                              text: `Marked "${ex.description}" as Paid.`,
                            });
                          }}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Mark Paid
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <TablePagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          itemLabel="expenses"
          onPageChange={pagination.setPage}
          className="rounded-b-xl"
        />
      </div>

      {/* Add Expense Modal (2-Column GrowNegosyo-Inspired, Native F.I. Marketing UI) */}
      <Dialog
        open={showModal}
        onOpenChange={setShowModal}
        title="Add expense"
        description="Record an operating cost and choose how much you have paid."
        className="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[76vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Column: Expense Details + Receipt */}
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-xl border border-border bg-card p-4 space-y-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <ReceiptText className="h-4 w-4 text-primary" />
                  Expense Details
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium block mb-1">Date</label>
                    <Input
                      type="date"
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">Expense Category</label>
                    <Select
                      value={selectedCatName}
                      onChange={(e) => setSelectedCatName(e.target.value)}
                    >
                      {expenseCategories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                      <option value="Other">Other</option>
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium block mb-1">
                    Total Amount ({settings.currencySymbol})
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      {settings.currencySymbol}
                    </span>
                    <Input
                      type="number"
                      min={1}
                      step="0.01"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="0.00"
                      className="pl-7 tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium block mb-1">Description</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={2}
                    placeholder="What was this expense for?"
                    required
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium block mb-1">Notes (optional)</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    placeholder="Additional details, plate number, or OR #"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Paperclip className="h-4 w-4 text-primary" />
                  Receipt (optional)
                </div>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setReceiptName(e.target.files?.[0]?.name ?? '')}
                  className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-muted/60 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted"
                />
                <p className="text-[11px] text-muted-foreground">
                  Private · JPG, PNG, WebP or PDF · up to 5 MB
                </p>
              </div>
            </div>

            {/* Right Column: Payment Details + Live Summary */}
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-4">
                <div className="text-xs font-semibold text-foreground">Payment Details</div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground block">
                    How much have you paid?
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['paid', 'Fully Paid'],
                        ['partially_paid', 'Partially Paid'],
                        ['unpaid', 'Not Yet Paid'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPaymentStatus(key)}
                        className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors text-center ${
                          paymentStatus === key
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {paymentStatus === 'partially_paid' && (
                  <div>
                    <label className="text-xs font-medium block mb-1">
                      Amount Paid Now ({settings.currencySymbol})
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={parsedTotal}
                      step="0.01"
                      value={partialPaidInput}
                      onChange={(e) => setPartialPaidInput(e.target.value)}
                      placeholder="0.00"
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                )}

                {paymentStatus !== 'unpaid' && (
                  <>
                    <div>
                      <label className="text-xs font-medium block mb-1">Paid From</label>
                      <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                        {moneyAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label className="text-xs font-medium block mb-1">Payment Method</label>
                      <Select
                        value={paymentMethod}
                        onChange={(e) =>
                          setPaymentMethod(
                            e.target.value as 'cash' | 'bank_transfer' | 'e_wallet'
                          )
                        }
                      >
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="e_wallet">E-Wallet (GCash / Maya)</option>
                      </Select>
                    </div>
                  </>
                )}

                {/* Live Summary Box */}
                <div className="rounded-xl border border-border bg-card p-3.5 space-y-2 text-xs">
                  <div className="font-semibold text-foreground">Summary</div>
                  <div className="flex justify-between text-muted-foreground tabular-nums">
                    <span>Total Expense</span>
                    <span className="font-medium text-foreground">
                      {formatCurrency(parsedTotal, settings.currencySymbol)}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground tabular-nums">
                    <span>Already Paid</span>
                    <span className="font-medium text-foreground">
                      {formatCurrency(computedPaid, settings.currencySymbol)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 tabular-nums">
                    <span className="font-semibold text-primary">Remaining to Pay</span>
                    <span className="font-bold text-primary">
                      {formatCurrency(computedRemaining, settings.currencySymbol)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-muted-foreground">Payment Status</span>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          paymentStatus === 'paid'
                            ? 'bg-emerald-500'
                            : paymentStatus === 'partially_paid'
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                      />
                      {paymentStatus === 'paid'
                        ? 'Fully Paid'
                        : paymentStatus === 'partially_paid'
                        ? 'Partially Paid'
                        : 'Not Yet Paid'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <Button type="submit" className="w-full">
                    Save expense
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => setShowModal(false)}
                  >
                    Cancel
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Recorded expenses count as operating costs, even before payment.
                </p>
              </div>
            </div>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
