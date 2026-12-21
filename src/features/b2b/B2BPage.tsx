import * as React from 'react';
import { Building2, Check, CheckCircle2, FileText, Pencil, Plus, Printer, ShieldCheck, X } from 'lucide-react';
import type { CreditTerms, Customer, PaymentMethod } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { canRolePerform } from '@/lib/domain';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function B2BPage() {
  const {
    customers,
    orders,
    payments,
    products,
    settings,
    currentUser,
    verifyPayment,
    settleCreditOrder,
    addCustomer,
    updateCustomer,
  } = usePosStore();

  const [statementCustomer, setStatementCustomer] = React.useState<Customer | null>(null);
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<Customer | null>(null);
  const [newName, setNewName] = React.useState('');
  const [newType, setNewType] = React.useState<Customer['type']>('hospital');
  const [newContact, setNewContact] = React.useState('');
  const [newPhone, setNewPhone] = React.useState('');
  const [newAddress, setNewAddress] = React.useState('');
  const [newTerms, setNewTerms] = React.useState<CreditTerms>('net_30');
  const [newLimit, setNewLimit] = React.useState(150000);
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const canVerify = currentUser ? canRolePerform(currentUser.role, 'payments:verify') : false;
  const canManage = currentUser ? canRolePerform(currentUser.role, 'b2b:manage_terms') : false;

  const pendingPayments = payments.filter((p) => p.verificationStatus === 'pending');
  const b2bCustomers = customers.filter((c) => c.type !== 'walk_in');

  const getCustomerStats = (custId: string) => {
    const custOrders = orders.filter((o) => o.customerId === custId && o.status === 'completed');
    const totalBilled = custOrders.reduce((s, o) => s + o.grandTotal, 0);
    const unpaidOrders = custOrders.filter((o) => o.paymentStatus === 'unpaid_credit');
    const unpaidBalance = unpaidOrders.reduce((s, o) => s + o.grandTotal, 0);
    const pendingBalance = custOrders
      .filter((o) => o.paymentStatus === 'pending_verification')
      .reduce((s, o) => s + o.grandTotal, 0);
    return { custOrders, unpaidOrders, totalBilled, unpaidBalance, pendingBalance };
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

  const handleSettleOrder = (orderId: string) => {
    const ref = window.prompt('Enter bank transfer / check / cash receipt reference number:');
    if (ref === null) return;
    const method: Exclude<PaymentMethod, 'credit'> = ref.trim() ? 'bank_transfer' : 'cash';
    const res = settleCreditOrder({
      orderId,
      method,
      referenceNo: ref.trim() || undefined,
      proofNote: 'Settled from B2B Monthly Statement',
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Settlement failed' });
    } else {
      setNotice({ type: 'success', text: 'B2B invoice settlement recorded.' });
    }
  };

  const openAddModal = () => {
    setEditingCustomer(null);
    setNewName('');
    setNewType('hospital');
    setNewContact('');
    setNewPhone('');
    setNewAddress('');
    setNewTerms('net_30');
    setNewLimit(150000);
    setShowAddModal(true);
  };

  const openEditModal = (c: Customer) => {
    setEditingCustomer(c);
    setNewName(c.name);
    setNewType(c.type);
    setNewContact(c.contactPerson);
    setNewPhone(c.phone);
    setNewAddress(c.address);
    setNewTerms(c.creditTerms);
    setNewLimit(c.creditLimit);
    setShowAddModal(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCustomer) {
      const res = updateCustomer(editingCustomer.id, {
        name: newName.trim(),
        type: newType,
        contactPerson: newContact.trim(),
        phone: newPhone.trim(),
        address: newAddress.trim(),
        creditTerms: newTerms,
        creditLimit: newLimit,
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: res.error ?? 'Failed to update account' });
      } else {
        setNotice({ type: 'success', text: `Updated B2B account: ${newName}.` });
        setShowAddModal(false);
        setEditingCustomer(null);
      }
      return;
    }

    const res = addCustomer({
      name: newName.trim(),
      type: newType,
      contactPerson: newContact.trim(),
      phone: newPhone.trim(),
      address: newAddress.trim(),
      creditTerms: newTerms,
      creditLimit: newLimit,
      customPrices: {},
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Failed to add account' });
    } else {
      setNotice({ type: 'success', text: `Added B2B account: ${newName}.` });
      setShowAddModal(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">B2B Billing &amp; Proofs</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Verify pending bank transfers and e-wallet proofs, manage hospital and company credit accounts, and issue monthly statements.
          </p>
        </div>
        {canManage && (
          <Button size="sm" onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Add B2B Account
          </Button>
        )}
      </div>

      {notice && (
        <Alert variant={notice.type === 'error' ? 'destructive' : 'success'}>
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <div>{notice.text}</div>
        </Alert>
      )}

      {/* Payment Proof Verification Queue */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Payment Proof Verification Queue ({pendingPayments.length} Pending)
              </CardTitle>
              <CardDescription>
                Bank transfers, e-wallets, and COD slips stay Pending until verified by the Owner or
                Staff Manager.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {pendingPayments.length === 0 ? (
            <div className="rounded-md border border-dashed py-6 text-center text-sm text-muted-foreground">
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
                      <TableCell className="text-right font-semibold">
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

      {/* B2B Hospital & Company Accounts */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                B2B Hospital &amp; Company Credit Accounts
              </CardTitle>
              <CardDescription>
                Net 15 / Net 30 billing, custom contracted gas rates, and consolidated monthly
                statements.
              </CardDescription>
            </div>
            {canManage && (
              <Button size="sm" onClick={openAddModal}>
                <Plus className="h-4 w-4" />
                Add B2B Account
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hospital / Company</TableHead>
                <TableHead>Terms</TableHead>
                <TableHead>Custom Pricing</TableHead>
                <TableHead className="text-right">Total Billed</TableHead>
                <TableHead className="text-right">Unpaid Credit</TableHead>
                <TableHead className="text-right">Statement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {b2bCustomers.map((c) => {
                const stats = getCustomerStats(c.id);
                const customRates = Object.entries(c.customPrices)
                  .map(
                    ([pid, price]) =>
                      `${products.find((p) => p.id === pid)?.name ?? pid}: ${formatCurrency(price, settings.currencySymbol)}`
                  )
                  .join(' • ');

                return (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className="font-semibold">{c.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {c.contactPerson} • {c.phone}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="info">{c.creditTerms.replace('_', ' ').toUpperCase()}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs">
                      {customRates || 'Standard retail rates'}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatCurrency(stats.totalBilled, settings.currencySymbol)}
                    </TableCell>
                    <TableCell className="text-right">
                      <span
                        className={`font-bold ${
                          stats.unpaidBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatCurrency(stats.unpaidBalance, settings.currencySymbol)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right space-x-1.5">
                      {canManage && (
                        <Button variant="ghost" size="sm" onClick={() => openEditModal(c)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setStatementCustomer(c)}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Statement
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
        {statementCustomer && (() => {
          const stats = getCustomerStats(statementCustomer.id);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Total Billed</div>
                  <div className="text-base font-bold">
                    {formatCurrency(stats.totalBilled, settings.currencySymbol)}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-3">
                  <div className="text-xs text-amber-800 dark:text-amber-300">Unpaid Credit</div>
                  <div className="text-base font-bold text-amber-900 dark:text-amber-200">
                    {formatCurrency(stats.unpaidBalance, settings.currencySymbol)}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3">
                  <div className="text-xs text-emerald-800 dark:text-emerald-300">Paid / Verified</div>
                  <div className="text-base font-bold text-emerald-900 dark:text-emerald-200">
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
                      <TableCell className="text-xs">{o.date}</TableCell>
                      <TableCell className="font-mono text-xs">#{o.receiptNumber}</TableCell>
                      <TableCell className="text-xs">{o.totalItemsSold} unit(s)</TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(o.grandTotal, settings.currencySymbol)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            o.paymentStatus === 'paid'
                              ? 'success'
                              : o.paymentStatus === 'pending_verification'
                              ? 'warning'
                              : 'destructive'
                          }
                        >
                          {o.paymentStatus.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {o.paymentStatus === 'unpaid_credit' && canVerify && (
                          <Button size="sm" variant="outline" onClick={() => handleSettleOrder(o.id)}>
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

      {/* Add / Edit B2B Account Modal */}
      <Dialog
        open={showAddModal}
        onOpenChange={(open) => {
          setShowAddModal(open);
          if (!open) setEditingCustomer(null);
        }}
        title={editingCustomer ? `Edit B2B Account: ${editingCustomer.name}` : 'Add B2B Hospital / Company Account'}
      >
        <form onSubmit={handleSaveCustomer} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Organization Name</label>
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Type</label>
              <Select
                value={newType}
                onChange={(e) => setNewType(e.target.value as Customer['type'])}
              >
                <option value="hospital">Hospital</option>
                <option value="clinic">Clinic</option>
                <option value="factory">Factory</option>
                <option value="business">Business</option>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Credit Terms</label>
              <Select
                value={newTerms}
                onChange={(e) => setNewTerms(e.target.value as CreditTerms)}
              >
                <option value="net_15">Net 15</option>
                <option value="net_30">Net 30</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Contact Person</label>
              <Input value={newContact} onChange={(e) => setNewContact(e.target.value)} required />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Phone</label>
              <Input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Address</label>
            <Input value={newAddress} onChange={(e) => setNewAddress(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">
              Credit Limit ({settings.currencySymbol})
            </label>
            <Input
              type="number"
              min={0}
              value={newLimit}
              onChange={(e) => setNewLimit(Number(e.target.value) || 0)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Account</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
