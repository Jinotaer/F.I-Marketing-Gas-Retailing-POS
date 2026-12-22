import * as React from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronsUpDown,
  CircleDot,
  Landmark,
  Plus,
  Search,
  SlidersHorizontal,
  Smartphone,
  Wallet,
} from 'lucide-react';
import type { MoneyAccount, MoneyMovement } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';

const MOVEMENT_LABELS: Record<MoneyMovement['movementType'], { label: string; dot: string }> = {
  payment: { label: 'Payment', dot: 'bg-emerald-500' },
  money_in: { label: 'Money In', dot: 'bg-emerald-500' },
  money_out: { label: 'Money Out', dot: 'bg-rose-500' },
  transfer: { label: 'Transfer', dot: 'bg-sky-500' },
  set_balance: { label: 'Balance Set', dot: 'bg-amber-500' },
};

export function MoneyAccountsPage() {
  const {
    moneyAccounts,
    moneyMovements,
    settings,
    addMoneyAccount,
    recordMoneyInOut,
    setMoneyAccountBalance,
    transferMoney,
  } = usePosStore();

  const [showAdd, setShowAdd] = React.useState(false);
  const [showTransfer, setShowTransfer] = React.useState(false);
  const [moneyInOutKind, setMoneyInOutKind] = React.useState<'money_in' | 'money_out' | null>(null);
  const [showSetBalance, setShowSetBalance] = React.useState(false);

  // Add Money Account Modal fields (GrowNegosyo style, remaining modal)
  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<MoneyAccount['type']>('cash');
  const [institution, setInstitution] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [currency, setCurrency] = React.useState('PHP');
  const [isDefault, setIsDefault] = React.useState(false);

  // Transfer / Money In-Out / Set Balance state
  const [fromId, setFromId] = React.useState(moneyAccounts[0]?.id ?? 'acc_cash');
  const [toId, setToId] = React.useState(moneyAccounts[1]?.id ?? 'acc_gcash');
  const [transferAmount, setTransferAmount] = React.useState(1000);
  const [transferNote, setTransferNote] = React.useState('');

  const [targetAccId, setTargetAccId] = React.useState(moneyAccounts[0]?.id ?? 'acc_cash');
  const [actionAmount, setActionAmount] = React.useState(0);
  const [actionRef, setActionRef] = React.useState('');

  // History filters & sorting
  const [search, setSearch] = React.useState('');
  const [filterAccount, setFilterAccount] = React.useState('all');
  const [filterType, setFilterType] = React.useState('all');
  const [sort, setSort] = React.useState<{ key: 'time' | 'amount'; dir: 'asc' | 'desc' }>({
    key: 'time',
    dir: 'desc',
  });
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const totalLiquidity = moneyAccounts.reduce((s, a) => s + a.balance, 0);

  const filterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'account',
        label: 'Account',
        icon: Wallet,
        options: moneyAccounts.map((a) => ({ value: a.id, label: a.name })),
      },
      {
        id: 'type',
        label: 'Movement Type',
        icon: CircleDot,
        options: [
          { value: 'payment', label: 'Payment', dotColor: 'bg-emerald-500' },
          { value: 'money_in', label: 'Money In', dotColor: 'bg-emerald-500' },
          { value: 'money_out', label: 'Money Out', dotColor: 'bg-rose-500' },
          { value: 'transfer', label: 'Transfer', dotColor: 'bg-sky-500' },
          { value: 'set_balance', label: 'Balance Set', dotColor: 'bg-amber-500' },
        ],
      },
    ],
    [moneyAccounts]
  );

  const filteredMovements = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = moneyMovements.filter((m) => {
      if (filterAccount !== 'all' && m.accountId !== filterAccount) return false;
      if (filterType !== 'all' && m.movementType !== filterType) return false;
      if (
        q &&
        !m.reference.toLowerCase().includes(q) &&
        !m.accountName.toLowerCase().includes(q) &&
        !m.recordedBy.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const cmp =
        sort.key === 'time'
          ? new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          : a.amount - b.amount;
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [moneyMovements, search, filterAccount, filterType, sort]);

  const pagination = usePagination(filteredMovements, 10);

  const toggleSort = (key: 'time' | 'amount') => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
    );
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addMoneyAccount({
      name: name.trim(),
      type,
      institution: institution.trim() || undefined,
      accountNumber: accountNumber.trim() || undefined,
      currency,
      isDefault,
      balance: 0,
    });
    if (res.ok) {
      setNotice({
        type: 'success',
        text: `Added account "${name.trim()}". Use Set Balance to establish an opening balance.`,
      });
      setName('');
      setInstitution('');
      setAccountNumber('');
      setIsDefault(false);
      setShowAdd(false);
    } else {
      setNotice({ type: 'error', text: res.error ?? 'Failed to add account.' });
    }
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const res = transferMoney(fromId, toId, transferAmount, transferNote);
    if (res.ok) {
      setNotice({
        type: 'success',
        text: `Transferred ${formatCurrency(transferAmount, settings.currencySymbol)}.`,
      });
      setTransferNote('');
      setShowTransfer(false);
    } else {
      setNotice({ type: 'error', text: res.error ?? 'Transfer failed.' });
    }
  };

  const handleMoneyInOut = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moneyInOutKind) return;
    const res = recordMoneyInOut(targetAccId, moneyInOutKind, actionAmount, actionRef);
    if (res.ok) {
      setNotice({
        type: 'success',
        text: `${moneyInOutKind === 'money_in' ? 'Money In' : 'Money Out'} recorded (${formatCurrency(actionAmount, settings.currencySymbol)}).`,
      });
      setActionAmount(0);
      setActionRef('');
      setMoneyInOutKind(null);
    } else {
      setNotice({ type: 'error', text: res.error ?? 'Action failed.' });
    }
  };

  const handleSetBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const res = setMoneyAccountBalance(targetAccId, actionAmount, actionRef);
    if (res.ok) {
      setNotice({ type: 'success', text: 'Account balance updated and logged.' });
      setActionRef('');
      setShowSetBalance(false);
    } else {
      setNotice({ type: 'error', text: res.error ?? 'Failed to set balance.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Money Accounts</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Monitor live cash, bank, and e-wallet balances and trace every peso moving in or out.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTargetAccId(moneyAccounts[0]?.id ?? 'acc_cash');
              setActionAmount(0);
              setActionRef('');
              setMoneyInOutKind('money_in');
            }}
          >
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
            Money In
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTargetAccId(moneyAccounts[0]?.id ?? 'acc_cash');
              setActionAmount(0);
              setActionRef('');
              setMoneyInOutKind('money_out');
            }}
          >
            <ArrowUpRight className="h-4 w-4 text-rose-600" />
            Money Out
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowTransfer(true)}>
            <ArrowLeftRight className="h-4 w-4" />
            Transfer
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const first = moneyAccounts[0];
              setTargetAccId(first?.id ?? 'acc_cash');
              setActionAmount(first?.balance ?? 0);
              setActionRef('');
              setShowSetBalance(true);
            }}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Set Balance
          </Button>
          <Button size="sm" onClick={() => setShowAdd(true)}>
            <Plus className="h-4 w-4" />
            Add Account
          </Button>
        </div>
      </div>

      {notice && (
        <Alert variant={notice.type === 'error' ? 'destructive' : 'success'}>
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <div>{notice.text}</div>
        </Alert>
      )}

      {/* Total Liquidity Strip + Account Cards */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          <div>
            <div className="text-xs font-medium text-muted-foreground">Total Money Today</div>
            <div className="text-3xl font-bold tracking-tight text-foreground tabular-nums mt-1">
              {formatCurrency(totalLiquidity, settings.currencySymbol)}
            </div>
          </div>
          <div className="text-xs text-muted-foreground tabular-nums">
            Across <strong>{moneyAccounts.length}</strong> active account
            {moneyAccounts.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {moneyAccounts.map((acc) => {
            const Icon =
              acc.type === 'bank' ? Landmark : acc.type === 'e_wallet' ? Smartphone : Wallet;
            return (
              <div
                key={acc.id}
                className="rounded-xl border border-border bg-background/60 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{acc.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {[acc.institution, acc.accountNumber].filter(Boolean).join(' · ') ||
                          acc.type.replace('_', ' ').toUpperCase()}
                      </div>
                    </div>
                  </div>
                  <Badge variant={acc.isDefault ? 'info' : 'secondary'}>
                    {acc.isDefault ? 'Default' : acc.currency ?? 'PHP'}
                  </Badge>
                </div>

                <div className="flex items-end justify-between gap-2 pt-1">
                  <div className="text-xl font-bold tabular-nums text-foreground">
                    {formatCurrency(acc.balance, settings.currencySymbol)}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetAccId(acc.id);
                      setActionAmount(acc.balance);
                      setActionRef('');
                      setShowSetBalance(true);
                    }}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Adjust
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Money History Ledger (Matches Users Table Design) */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search money history..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
            <TableFilterPopover
              attributes={filterAttributes}
              values={{ account: filterAccount, type: filterType }}
              onChange={(attrId, val) => {
                if (attrId === 'account') setFilterAccount(val);
                else if (attrId === 'type') setFilterType(val);
              }}
              onClearAll={() => {
                setFilterAccount('all');
                setFilterType('all');
              }}
            />
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">Money History Ledger</span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">
                <button
                  type="button"
                  onClick={() => toggleSort('time')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  Date &amp; Time
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead>Account</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Recorded By</TableHead>
              <TableHead className="text-right pr-4">
                <button
                  type="button"
                  onClick={() => toggleSort('amount')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors ml-auto"
                >
                  Amount
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.paginatedItems.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="text-center py-10 text-sm text-muted-foreground">
                  No money movements match your filter.
                </TableCell>
              </TableRow>
            ) : (
              pagination.paginatedItems.map((m) => {
                const meta = MOVEMENT_LABELS[m.movementType];
                return (
                  <TableRow key={m.id}>
                    <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {new Date(m.timestamp).toLocaleString()}
                    </TableCell>
                    <TableCell className="font-medium text-sm">{m.accountName}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground whitespace-nowrap">
                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                        {meta.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m.reference}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m.recordedBy}</TableCell>
                    <TableCell
                      className={`text-right pr-4 font-semibold tabular-nums whitespace-nowrap ${
                        m.amount >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {m.amount >= 0 ? '+' : ''}
                      {formatCurrency(m.amount, settings.currencySymbol)}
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
          itemLabel="movements"
          onPageChange={pagination.setPage}
          className="rounded-b-xl"
        />
      </div>

      {/* Add Money Account Modal (Matches Image 3 fields, remaining a modal) */}
      <Dialog
        open={showAdd}
        onOpenChange={setShowAdd}
        title="Add money account"
        description="Add as many accounts as you need. Use Set Balance to establish a balance on any date."
        className="max-w-xl"
      >
        <form onSubmit={handleAddAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-medium block mb-1">Account name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Petty Cash, BDO Corporate"
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Account type</label>
              <Select
                value={type}
                onChange={(e) => setType(e.target.value as MoneyAccount['type'])}
              >
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
                <option value="e_wallet">E-Wallet</option>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Institution (optional)</label>
              <Input
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="e.g., BDO, BPI, GCash, Maya"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Account reference (optional)</label>
              <Input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="e.g., 0041-8892-1044"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Currency</label>
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                <option value="PHP">PHP — Philippine peso</option>
                <option value="USD">USD — US dollar</option>
              </Select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                Make default account
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>
              Cancel
            </Button>
            <Button type="submit">Save account</Button>
          </div>
        </form>
      </Dialog>

      {/* Money In / Money Out Modal */}
      <Dialog
        open={Boolean(moneyInOutKind)}
        onOpenChange={(open) => {
          if (!open) setMoneyInOutKind(null);
        }}
        title={moneyInOutKind === 'money_in' ? 'Record Money In' : 'Record Money Out'}
      >
        <form onSubmit={handleMoneyInOut} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Account</label>
            <Select value={targetAccId} onChange={(e) => setTargetAccId(e.target.value)}>
              {moneyAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatCurrency(a.balance, settings.currencySymbol)})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">
              Amount ({settings.currencySymbol})
            </label>
            <Input
              type="number"
              min={1}
              step="0.01"
              value={actionAmount}
              onChange={(e) => setActionAmount(Number(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Reference / Reason</label>
            <Input
              value={actionRef}
              onChange={(e) => setActionRef(e.target.value)}
              placeholder={
                moneyInOutKind === 'money_in'
                  ? 'e.g., Owner capital injection'
                  : 'e.g., Owner draw / misc payout'
              }
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setMoneyInOutKind(null)}>
              Cancel
            </Button>
            <Button type="submit">
              {moneyInOutKind === 'money_in' ? 'Record Money In' : 'Record Money Out'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Set Balance Modal */}
      <Dialog
        open={showSetBalance}
        onOpenChange={setShowSetBalance}
        title="Set Account Balance"
        description="Reconcile an account's recorded balance against actual cash/bank count."
      >
        <form onSubmit={handleSetBalance} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Account</label>
            <Select
              value={targetAccId}
              onChange={(e) => {
                setTargetAccId(e.target.value);
                const found = moneyAccounts.find((a) => a.id === e.target.value);
                if (found) setActionAmount(found.balance);
              }}
            >
              {moneyAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (Current: {formatCurrency(a.balance, settings.currencySymbol)})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">
              New Balance ({settings.currencySymbol})
            </label>
            <Input
              type="number"
              step="0.01"
              value={actionAmount}
              onChange={(e) => setActionAmount(Number(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Audit Note</label>
            <Input
              value={actionRef}
              onChange={(e) => setActionRef(e.target.value)}
              placeholder="e.g., Bank statement reconciliation"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowSetBalance(false)}>
              Cancel
            </Button>
            <Button type="submit">Apply Balance</Button>
          </div>
        </form>
      </Dialog>

      {/* Transfer Funds Modal */}
      <Dialog open={showTransfer} onOpenChange={setShowTransfer} title="Transfer Between Accounts">
        <form onSubmit={handleTransfer} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">From Account</label>
              <Select value={fromId} onChange={(e) => setFromId(e.target.value)}>
                {moneyAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">To Account</label>
              <Select value={toId} onChange={(e) => setToId(e.target.value)}>
                {moneyAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">
              Amount ({settings.currencySymbol})
            </label>
            <Input
              type="number"
              min={1}
              step="0.01"
              value={transferAmount}
              onChange={(e) => setTransferAmount(Number(e.target.value) || 0)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Note (Optional)</label>
            <Input
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              placeholder="e.g., Evening bank deposit"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowTransfer(false)}>
              Cancel
            </Button>
            <Button type="submit">Confirm Transfer</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
