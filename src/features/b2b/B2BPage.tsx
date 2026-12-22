import * as React from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  CircleDot,
  Clock,
  Copy,
  Download,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Tag,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { CreditTerms, Customer, Order, PaymentMethod } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { canRolePerform, computeArAging } from '@/lib/domain';
import { addDaysISO, exportToCsv, formatCurrency, getTodayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';
import { CallsPage } from '@/features/calls/CallsPage';

type ContactsView = 'contacts' | 'ar_aging' | 'proofs' | 'calls';

function StatusDotPill({
  label,
  tone,
}: {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
}) {
  const dotClass =
    tone === 'emerald'
      ? 'bg-emerald-500'
      : tone === 'amber'
      ? 'bg-amber-500'
      : tone === 'rose'
      ? 'bg-rose-500'
      : 'bg-slate-400';

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground whitespace-nowrap">
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}

function resolveContactRole(c: Customer): 'customer' | 'supplier' | 'both' {
  if (c.contactRole) return c.contactRole;
  return c.type === 'supplier' ? 'supplier' : 'customer';
}

function outstanding(order: Order) {
  return Math.max(0, Number((order.grandTotal - (order.amountPaid ?? 0)).toFixed(2)));
}

export function B2BPage() {
  const {
    customers,
    orders,
    payments,
    products,
    callLogs,
    settings,
    currentUser,
    verifyPayment,
    settleCreditOrder,
    addCustomer,
    updateCustomer,
  } = usePosStore();

  const [view, setView] = React.useState<ContactsView>('contacts');
  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState('all');
  const [termsFilter, setTermsFilter] = React.useState('all');
  const [sort, setSort] = React.useState<{ key: 'name' | 'billed' | 'unpaid'; dir: 'asc' | 'desc' }>({
    key: 'name',
    dir: 'asc',
  });

  const [paymentOrderId, setPaymentOrderId] = React.useState<string | null>(null);
  const [amountText, setAmountText] = React.useState('');
  const [method, setMethod] = React.useState<Exclude<PaymentMethod, 'credit'>>('cash');
  const [reference, setReference] = React.useState('');
  const [paymentError, setPaymentError] = React.useState('');
  const paymentOrder = orders.find((order) => order.id === paymentOrderId);
  const balance = paymentOrder ? outstanding(paymentOrder) : 0;
  const validFormat = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(amountText.trim());
  const amount = validFormat ? Number(amountText.replace(/,/g, '')) : 0;
  const validAmount = amount > 0 && amount <= balance;

  const [statementCustomer, setStatementCustomer] = React.useState<Customer | null>(null);
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<Customer | null>(null);

  // GrowNegosyo Add Contact form fields
  const [contactRole, setContactRole] = React.useState<'customer' | 'supplier' | 'both'>('customer');
  const [contactName, setContactName] = React.useState('');
  const [businessName, setBusinessName] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [creditTerms, setCreditTerms] = React.useState<CreditTerms>('net_30');
  const [creditLimit, setCreditLimit] = React.useState(150000);
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const canVerify = currentUser ? canRolePerform(currentUser.role, 'payments:verify') : false;
  const canManage = currentUser ? canRolePerform(currentUser.role, 'b2b:manage_terms') : false;

  const pendingPayments = payments.filter((p) => p.verificationStatus === 'pending');
  const missedCalls = callLogs.filter((c) => c.status === 'missed').length;
  const directoryContacts = customers.filter((c) => c.type !== 'walk_in');
  const todayIso = getTodayISO();
  const arAging = React.useMemo(() => computeArAging(orders, todayIso), [orders, todayIso]);
  const openReceivables = React.useMemo(
    () =>
      orders
        .filter((o) => o.status === 'completed' && outstanding(o) > 0)
        .map((o) => {
          const remaining = outstanding(o);
          const dueIso = o.dueDate ?? addDaysISO(o.date, 30);
          const daysPastDue = Math.floor(
            (new Date(`${todayIso}T00:00:00`).getTime() - new Date(`${dueIso}T00:00:00`).getTime()) /
              86400000
          );
          return { order: o, remaining, dueIso, daysPastDue };
        }),
    [orders, todayIso]
  );

  const getCustomerStats = React.useCallback(
    (custId: string) => {
      const custOrders = orders.filter((o) => o.customerId === custId && o.status === 'completed');
      const totalBilled = custOrders.reduce((s, o) => s + o.grandTotal, 0);
      const unpaidOrders = custOrders.filter((o) => outstanding(o) > 0);
      const unpaidBalance = unpaidOrders.reduce((s, o) => s + outstanding(o), 0);
      const pendingBalance = payments
        .filter((p) => p.verificationStatus === 'pending' && custOrders.some((o) => o.id === p.orderId))
        .reduce((s, p) => s + p.amount, 0);
      return { custOrders, unpaidOrders, totalBilled, unpaidBalance, pendingBalance };
    },
    [orders, payments]
  );

  const filterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'role',
        label: 'Contact Type',
        icon: Users,
        options: [
          { value: 'customer', label: 'Customer', dotColor: 'bg-emerald-500' },
          { value: 'supplier', label: 'Supplier', dotColor: 'bg-sky-500' },
          { value: 'both', label: 'Both', dotColor: 'bg-violet-500' },
        ],
      },
      {
        id: 'terms',
        label: 'Credit Terms',
        icon: Clock,
        options: [
          { value: 'walk_in', label: 'Walk-in / Cash' },
          { value: 'net_15', label: 'Net 15' },
          { value: 'net_30', label: 'Net 30' },
        ],
      },
    ],
    []
  );

  const filteredContacts = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = directoryContacts.filter((c) => {
      const r = resolveContactRole(c);
      if (roleFilter !== 'all' && r !== roleFilter) return false;
      if (termsFilter !== 'all' && c.creditTerms !== termsFilter) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.contactPerson.toLowerCase().includes(q) &&
        !(c.businessName ?? '').toLowerCase().includes(q) &&
        !(c.email ?? '').toLowerCase().includes(q) &&
        !c.phone.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sort.key === 'name') cmp = a.name.localeCompare(b.name);
      else if (sort.key === 'billed') {
        cmp = getCustomerStats(a.id).totalBilled - getCustomerStats(b.id).totalBilled;
      } else {
        cmp = getCustomerStats(a.id).unpaidBalance - getCustomerStats(b.id).unpaidBalance;
      }
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [directoryContacts, search, roleFilter, termsFilter, sort, getCustomerStats]);

  const pagination = usePagination(filteredContacts, 10);

  const toggleSort = (key: 'name' | 'billed' | 'unpaid') => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
    );
  };

  const handleVerify = (paymentId: string, decision: 'verified' | 'rejected') => {
    const res = verifyPayment(paymentId, decision);
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Verification failed' });
    } else {
      setNotice({
        type: 'success',
        text: `Payment proof marked as ${decision.toUpperCase()}.`,
      });
    }
  };

  const openPayment = (orderId: string) => {
    setPaymentOrderId(orderId);
    setAmountText('');
    setMethod('cash');
    setReference('');
    setPaymentError('');
    setNotice(null);
  };

  const handlePayment = (event: React.FormEvent) => {
    event.preventDefault();
    if (!paymentOrder) return;
    if (!validAmount) {
      setPaymentError('Enter an amount above zero and up to the balance, with at most two decimal places.');
      return;
    }
    const result = settleCreditOrder({
      orderId: paymentOrder.id,
      method,
      amount,
      referenceNo: reference.trim() || undefined,
      proofNote: 'Settled from AR / Monthly Statement',
    });
    if (!result.ok) {
      setPaymentError(result.error ?? 'Payment failed. Try again.');
      return;
    }
    const remaining = formatCurrency(balance - amount, settings.currencySymbol);
    setNotice({
      type: 'success',
      text: `Payment recorded for invoice #${paymentOrder.receiptNumber}. Remaining balance ${remaining}.`,
    });
    setPaymentOrderId(null);
  };

  const openAddModal = () => {
    setEditingCustomer(null);
    setContactRole('customer');
    setContactName('');
    setBusinessName('');
    setMobile('');
    setEmail('');
    setAddress('');
    setNotes('');
    setCreditTerms('net_30');
    setCreditLimit(150000);
    setShowAddModal(true);
  };

  const openEditModal = (c: Customer) => {
    setEditingCustomer(c);
    setContactRole(resolveContactRole(c));
    setContactName(c.contactPerson || c.name);
    setBusinessName(c.businessName ?? c.name);
    setMobile(c.phone);
    setEmail(c.email ?? '');
    setAddress(c.address);
    setNotes(c.notes ?? '');
    setCreditTerms(c.creditTerms);
    setCreditLimit(c.creditLimit);
    setShowAddModal(true);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    const displayTitle = businessName.trim() || contactName.trim();
    const derivedType: Customer['type'] =
      contactRole === 'supplier' ? 'supplier' : editingCustomer?.type ?? 'business';

    if (editingCustomer) {
      const res = updateCustomer(editingCustomer.id, {
        name: displayTitle,
        businessName: businessName.trim() || undefined,
        contactRole,
        type: derivedType,
        contactPerson: contactName.trim(),
        phone: mobile.trim(),
        email: email.trim() || undefined,
        address: address.trim(),
        notes: notes.trim() || undefined,
        creditTerms,
        creditLimit,
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: res.error ?? 'Failed to update contact.' });
      } else {
        setNotice({ type: 'success', text: `Updated contact: ${displayTitle}.` });
        setShowAddModal(false);
        setEditingCustomer(null);
      }
      return;
    }

    const res = addCustomer({
      name: displayTitle,
      businessName: businessName.trim() || undefined,
      contactRole,
      type: derivedType,
      contactPerson: contactName.trim(),
      phone: mobile.trim(),
      email: email.trim() || undefined,
      address: address.trim(),
      notes: notes.trim() || undefined,
      creditTerms,
      creditLimit,
      customPrices: {},
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Failed to save contact.' });
    } else {
      setNotice({ type: 'success', text: `Saved contact: ${displayTitle}.` });
      setShowAddModal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header with View Dropdown + Add Contact CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Contacts</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Save customer and supplier information, verify payment proofs, and track B2B statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Contacts section"
            value={view}
            onChange={(e) => setView(e.target.value as ContactsView)}
            className="h-9 w-56 text-xs font-medium"
          >
            <option value="contacts">Contacts ({directoryContacts.length})</option>
            <option value="ar_aging">AR Aging &amp; Receivables ({openReceivables.length})</option>
            <option value="proofs">Payment Proofs ({pendingPayments.length} pending)</option>
            <option value="calls">
              Customer Calls {missedCalls > 0 ? `(${missedCalls} missed)` : `(${callLogs.length})`}
            </option>
          </Select>

          {canManage && view === 'contacts' && (
            <Button size="sm" onClick={openAddModal}>
              <Plus className="h-4 w-4" />
              Add Contact
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant={notice.type === 'error' ? 'destructive' : 'success'}>
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <div>{notice.text}</div>
        </Alert>
      )}

      {/* VIEW 1: CONTACTS TABLE (Matches redesigned Users table) */}
      {view === 'contacts' && (
        <div className="rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search contacts..."
                  className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                />
              </div>
              <TableFilterPopover
                attributes={filterAttributes}
                values={{ role: roleFilter, terms: termsFilter }}
                onChange={(attrId, val) => {
                  if (attrId === 'role') setRoleFilter(val);
                  else if (attrId === 'terms') setTermsFilter(val);
                }}
                onClearAll={() => {
                  setRoleFilter('all');
                  setTermsFilter('all');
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
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Contact / Business
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Mobile &amp; Email</TableHead>
                <TableHead>Terms</TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleSort('billed')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Total Billed
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleSort('unpaid')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Balance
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
                    No contacts match your search or filter.
                  </TableCell>
                </TableRow>
              ) : (
                pagination.paginatedItems.map((c, idx) => {
                  const stats = getCustomerStats(c.id);
                  const r = resolveContactRole(c);
                  const rowNum = (pagination.page - 1) * pagination.pageSize + idx + 1;
                  const code = `CNT-${String(rowNum).padStart(3, '0')}`;
                  const roleLabel =
                    r === 'both' ? 'Customer & Supplier' : r === 'supplier' ? 'Supplier' : 'Customer';
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums">
                        {code}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-foreground">{c.name}</div>
                        <div className="text-xs text-muted-foreground">{c.contactPerson}</div>
                      </TableCell>
                      <TableCell>
                        <StatusDotPill
                          label={roleLabel}
                          tone={r === 'supplier' ? 'amber' : r === 'both' ? 'slate' : 'emerald'}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div>{c.phone || '—'}</div>
                        {c.email && <div className="text-[11px]">{c.email}</div>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {c.creditTerms.replace('_', ' ').toUpperCase()}
                      </TableCell>
                      <TableCell className="text-sm font-medium tabular-nums">
                        {formatCurrency(stats.totalBilled, settings.currencySymbol)}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        <span
                          className={`text-sm font-semibold ${
                            stats.unpaidBalance > 0
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {formatCurrency(stats.unpaidBalance, settings.currencySymbol)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right pr-4 space-x-2 whitespace-nowrap">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setStatementCustomer(c)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <FileText className="h-3 w-3" />
                          Statement
                        </button>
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
            itemLabel="contacts"
            onPageChange={pagination.setPage}
            className="rounded-b-xl"
          />
        </div>
      )}

      {/* VIEW 1B: ACCOUNTS RECEIVABLE AGING REPORT */}
      {view === 'ar_aging' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Current (Not Due)', val: arAging.current, tone: 'text-emerald-700 dark:text-emerald-400' },
              { label: '1–30 Days Overdue', val: arAging.days1To30, tone: 'text-amber-700 dark:text-amber-400' },
              { label: '31–60 Days Overdue', val: arAging.days31To60, tone: 'text-amber-700 dark:text-amber-400' },
              { label: '61–90 Days Overdue', val: arAging.days61To90, tone: 'text-rose-600 dark:text-rose-400' },
              { label: '90+ Days Overdue', val: arAging.over90, tone: 'text-destructive' },
            ].map((b) => (
              <Card key={b.label} className="p-3.5">
                <div className="text-[11px] text-muted-foreground">{b.label}</div>
                <div className={`text-base font-bold mt-1 tabular-nums ${b.tone}`}>
                  {formatCurrency(b.val, settings.currencySymbol)}
                </div>
              </Card>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="text-xs font-semibold">
                Open Credit Invoices ({openReceivables.length}) · Total Receivable:{' '}
                <span className="text-primary tabular-nums">
                  {formatCurrency(arAging.totalReceivable, settings.currencySymbol)}
                </span>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportToCsv(
                    `fi-marketing-ar-aging-${todayIso}.csv`,
                    ['Receipt #', 'Date', 'Due Date', 'Customer', 'PO #', 'Total', 'Paid', 'Remaining', 'Days Past Due'],
                    openReceivables.map((r) => [
                      `#${r.order.receiptNumber}`,
                      r.order.date,
                      r.dueIso,
                      r.order.customerName,
                      r.order.purchaseOrder?.poNumber ?? '',
                      r.order.grandTotal,
                      r.order.amountPaid ?? 0,
                      r.remaining,
                      Math.max(0, r.daysPastDue),
                    ])
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export AR CSV
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Invoice #</TableHead>
                  <TableHead>Customer / PO #</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Remaining</TableHead>
                  <TableHead className="text-right pr-4">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {openReceivables.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-sm text-muted-foreground">
                      Zero unpaid credit balances. All receivables are settled!
                    </TableCell>
                  </TableRow>
                ) : (
                  openReceivables.map(({ order, remaining, dueIso, daysPastDue }) => (
                    <TableRow key={order.id}>
                      <TableCell className="pl-4 font-mono text-xs font-semibold">
                        #{order.receiptNumber}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">{order.customerName}</div>
                        {order.purchaseOrder?.poNumber && (
                          <div className="text-[11px] text-primary font-mono">
                            PO #{order.purchaseOrder.poNumber}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {dueIso}
                      </TableCell>
                      <TableCell>
                        <StatusDotPill
                          label={daysPastDue > 0 ? `${daysPastDue}d Overdue` : 'Current'}
                          tone={daysPastDue > 0 ? 'rose' : 'emerald'}
                        />
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatCurrency(order.amountPaid ?? 0, settings.currencySymbol)}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-sm text-amber-700 dark:text-amber-400 tabular-nums">
                        {formatCurrency(remaining, settings.currencySymbol)}
                      </TableCell>
                      <TableCell className="text-right pr-4 space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            const msg = `Payment Reminder from ${settings.companyName}: Invoice #${order.receiptNumber}${order.purchaseOrder?.poNumber ? ` (PO #${order.purchaseOrder.poNumber})` : ''} for ${order.customerName} has a remaining balance of ${formatCurrency(remaining, settings.currencySymbol)} (Due: ${dueIso}). Thank you!`;
                            navigator.clipboard?.writeText(msg).catch(() => {});
                            setNotice({ type: 'success', text: `Payment reminder copied for ${order.customerName}.` });
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                          <Copy className="h-3 w-3" />
                          Reminder
                        </button>
                        {canVerify && (
                          <button
                            type="button"
                            onClick={() => openPayment(order.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                          >
                            Record Payment
                          </button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* VIEW 2: PAYMENT PROOF VERIFICATION QUEUE */}
      {view === 'proofs' && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Payment Proof Verification Queue ({pendingPayments.length} Pending)
            </CardTitle>
            <CardDescription>
              Bank transfers, e-wallets, and COD slips stay Pending until verified by the Owner.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {pendingPayments.length === 0 ? (
              <div className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
                All bank transfer, e-wallet, and COD payment proofs are verified.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Receipt #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Reference / Proof Note</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Verification</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingPayments.map((p) => {
                    const cust = customers.find((c) => c.id === p.customerId);
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono font-semibold">#{p.receiptNumber}</TableCell>
                        <TableCell className="font-medium">{cust?.name ?? p.customerId}</TableCell>
                        <TableCell>
                          <Badge variant="warning">{p.method.replace('_', ' ').toUpperCase()}</Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-mono font-semibold">{p.referenceNo ?? 'No Ref'}</div>
                          <div className="text-muted-foreground">{p.proofNote}</div>
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(p.amount, settings.currencySymbol)}
                        </TableCell>
                        <TableCell className="text-right space-x-1.5">
                          <Button
                            size="sm"
                            disabled={!canVerify}
                            onClick={() => handleVerify(p.id, 'verified')}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Verify
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!canVerify}
                            onClick={() => handleVerify(p.id, 'rejected')}
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* VIEW 3: CUSTOMER CALLS */}
      {view === 'calls' && <CallsPage />}

      {/* Consolidated Monthly Statement Dialog */}
      <Dialog
        open={Boolean(statementCustomer)}
        onOpenChange={(open) => {
          if (!open) setStatementCustomer(null);
        }}
        title={`Monthly Statement: ${statementCustomer?.name ?? ''}`}
        description={`Terms: ${statementCustomer?.creditTerms.replace('_', ' ').toUpperCase() ?? ''} • Contact: ${statementCustomer?.contactPerson ?? ''}`}
        className="max-w-2xl"
      >
        {statementCustomer &&
          (() => {
            const stats = getCustomerStats(statementCustomer.id);
            const customRates = Object.entries(statementCustomer.customPrices)
              .map(
                ([pid, price]) =>
                  `${products.find((p) => p.id === pid)?.name ?? pid}: ${formatCurrency(price, settings.currencySymbol)}`
              )
              .join(' • ');
            return (
              <div className="space-y-4">
                {customRates && (
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground flex items-center gap-2">
                    <Tag className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>Contracted rates: {customRates}</span>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-border bg-muted/40 p-3">
                    <div className="text-xs text-muted-foreground">Total Billed</div>
                    <div className="text-base font-bold tabular-nums">
                      {formatCurrency(stats.totalBilled, settings.currencySymbol)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-3">
                    <div className="text-xs text-amber-800 dark:text-amber-300">Unpaid Credit</div>
                    <div className="text-base font-bold text-amber-900 dark:text-amber-200 tabular-nums">
                      {formatCurrency(stats.unpaidBalance, settings.currencySymbol)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3">
                    <div className="text-xs text-emerald-800 dark:text-emerald-300">
                      Paid / Verified
                    </div>
                    <div className="text-base font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
                      {formatCurrency(
                        stats.totalBilled - stats.unpaidBalance - stats.pendingBalance,
                        settings.currencySymbol
                      )}
                    </div>
                  </div>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Receipt #</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.custOrders.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell className="text-xs tabular-nums">{o.date}</TableCell>
                        <TableCell className="font-mono text-xs">#{o.receiptNumber}</TableCell>
                        <TableCell className="text-xs">{o.totalItemsSold} unit(s)</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatCurrency(o.grandTotal, settings.currencySymbol)}
                        </TableCell>
                        <TableCell>
                          <StatusDotPill
                            label={o.paymentStatus.replace('_', ' ')}
                            tone={
                              o.paymentStatus === 'paid'
                                ? 'emerald'
                                : o.paymentStatus === 'pending_verification'
                                ? 'amber'
                                : 'rose'
                            }
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          {outstanding(o) > 0 && canVerify && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openPayment(o.id)}
                            >
                              Record Payment
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <div className="no-print flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setStatementCustomer(null)}>
                    Close
                  </Button>
                  <Button onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    Print Statement
                  </Button>
                </div>
              </div>
            );
          })()}
      </Dialog>

      {paymentOrder && (
        <Dialog
          open
          title={`Record payment · #${paymentOrder.receiptNumber}`}
          description={paymentOrder.customerName}
          onOpenChange={() => setPaymentOrderId(null)}
        >
          <form onSubmit={handlePayment} className="space-y-4 text-sm">
            <div className="flex justify-between rounded-lg bg-muted p-3">
              <span>Outstanding balance</span>
              <strong>{formatCurrency(balance, settings.currencySymbol)}</strong>
            </div>
            <div>
              <label htmlFor="invoice-amount" className="font-medium">Amount received</label>
              <div className="mt-1 flex flex-wrap gap-2">
                <Input
                  id="invoice-amount"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amountText}
                  aria-invalid={Boolean(paymentError)}
                  className="min-w-28 flex-1"
                  onChange={(e) => {
                    setAmountText(e.target.value);
                    setPaymentError('');
                  }}
                />
                <Button type="button" variant="outline" onClick={() => {
                  setAmountText(balance.toFixed(2));
                  setPaymentError('');
                }}>
                  Pay full balance
                </Button>
              </div>
            </div>
            <label className="block font-medium">
              Payment method
              <Select className="mt-1" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="gcash">GCash</option>
                <option value="maya">Maya</option>
                <option value="check">Check</option>
              </Select>
            </label>
            <label className="block font-medium">
              Reference number (optional)
              <Input className="mt-1" value={reference} onChange={(e) => setReference(e.target.value)} />
            </label>
            {paymentError && <Alert variant="destructive">{paymentError}</Alert>}
            <div className="flex justify-between" aria-live="polite">
              Balance after payment
              <strong>{validAmount ? formatCurrency(balance - amount, settings.currencySymbol) : '—'}</strong>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPaymentOrderId(null)}>Cancel</Button>
              <Button type="submit">Confirm payment</Button>
            </div>
          </form>
        </Dialog>
      )}

      {/* GrowNegosyo-style Add / Edit Contact Modal */}
      <Dialog
        open={showAddModal}
        onOpenChange={(open) => {
          setShowAddModal(open);
          if (!open) setEditingCustomer(null);
        }}
        title={editingCustomer ? `Edit Contact: ${editingCustomer.name}` : 'Add Contact'}
        description="Save customer and supplier information."
        className="max-w-2xl"
      >
        <form onSubmit={handleSaveContact} className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
          {/* Contact Type 3-Card Selector */}
          <div className="space-y-2">
            <label className="text-xs font-medium block text-foreground">Contact type</label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'customer', label: 'Customer', icon: UserIcon },
                  { id: 'supplier', label: 'Supplier', icon: Building2 },
                  { id: 'both', label: 'Both', icon: Users },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = contactRole === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setContactRole(opt.id)}
                    className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-primary bg-primary/5 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Choose Both if this contact is a customer and a supplier.
            </p>
          </div>

          {/* Basic Information */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <UserIcon className="h-3.5 w-3.5 text-primary" />
              Basic Information
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Contact Name *</label>
                <Input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="e.g. Juan Dela Cruz"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Business Name (optional)</label>
                <Input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. St. Jude Medical Center"
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Mobile Number (optional)</label>
                <Input
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="e.g. 0917 123 4567"
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Email Address (optional)</label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. juan@example.com"
                />
              </div>
            </div>

            {contactRole !== 'supplier' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-xs font-medium block mb-1">Credit Terms</label>
                  <Select
                    value={creditTerms}
                    onChange={(e) => setCreditTerms(e.target.value as CreditTerms)}
                  >
                    <option value="walk_in">Walk-in / Cash</option>
                    <option value="net_15">Net 15</option>
                    <option value="net_30">Net 30</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Credit Limit ({settings.currencySymbol})
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(Number(e.target.value) || 0)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Additional Details — Optional */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              Additional Details
              <span className="font-normal text-muted-foreground">— Optional</span>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Address</label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
                placeholder="Street, barangay, city or municipality, province"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Notes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Internal notes about this contact"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Check className="h-4 w-4" />
              Save Contact
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

// Keep icon imports clean for reuse
export { Calendar, CircleDot };
